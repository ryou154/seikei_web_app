import "./plan-policy.js";
const content = document.getElementById("chat-content");
const messages = document.getElementById("chat-messages");
const input = document.getElementById("chat-input");
const imageInput = document.getElementById("chat-image");
const status = document.getElementById("chat-status");
const summary = document.getElementById("chat-summary");
const conversation = [];
const accessDialog = document.createElement("dialog");
accessDialog.style.cssText = "border:1px solid #cfe3ea;border-radius:12px;padding:28px;max-width:460px;color:#173c4e;box-shadow:0 20px 60px rgba(23,60,78,.2)";
accessDialog.innerHTML = "<h2>チャット相談は有料プラン限定です</h2><p>この画面は有料プランのユーザーのみ利用できます。</p><div><button type=\"button\" data-plan-link>有料プランに変更する</button><button type=\"button\" data-home-link>ホーム画面に戻る</button></div>";
document.body.append(accessDialog);
accessDialog.querySelector("[data-plan-link]").addEventListener("click", () => { location.href = "/plans.html"; });
accessDialog.querySelector("[data-home-link]").addEventListener("click", () => { location.href = "/home.html"; });
const accessNote = document.createElement("p"); accessNote.id = "chat-access-note"; content.querySelector("section")?.insertBefore(accessNote, messages);
function updateAccess() { const planType = window.PlanPolicy?.currentPlanType?.() || "free"; const plan = window.PlanPolicy?.getPlanPolicy?.(planType); const allowed = Boolean(plan?.chatLimit); content.hidden = !allowed; if (!allowed && !accessDialog.open) accessDialog.showModal(); if (allowed && accessDialog.open) accessDialog.close(); accessNote.textContent = allowed ? `現在のプラン：${planType === "trial" ? "無料トライアル" : planType === "annual" ? "年額プラン" : "月額プラン"}` : ""; input.disabled = !allowed; imageInput.disabled = !allowed; document.querySelector("#chat-form button")?.toggleAttribute("disabled", !allowed); }
function escapeHtml(text) { return text.replace(/[&<>\"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[char])); }
function formatAssistantText(text) {
  return escapeHtml(text).split(/\n{2,}/).map((block) => {
    let html = block.trim().replace(/^###\s+(.+)$/gm, "<h3>$1</h3>").replace(/^##\s+(.+)$/gm, "<h3>$1</h3>").replace(/^#\s+(.+)$/gm, "<h3>$1</h3>");
    html = html.replace(/^\*\s+(.+)$/gm, "<li>$1</li>").replace(/(<li>.*<\/li>\n?)+/g, (list) => `<ul>${list}</ul>`);
    html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
    return `<div>${html}</div>`;
  }).join("");
}
function addDemoReport() {
  addMessage("user", "二重や目元の印象を自然に整えたいです。ダウンタイムも気になります。");
  const report = document.createElement("div");
  report.className = "chat-answer-report";
  report.innerHTML = "<p>ご希望を整理しました。自然な変化を重視する場合は、医師に次の点を確認するとよさそうです。</p><div class=\"answer-card\"><strong>相談内容</strong><span>二重・目元 / 自然な印象 / ダウンタイムを抑えたい</span></div><div class=\"answer-card\"><strong>検討候補</strong><span>埋没法など、切開を伴わない方法を候補として相談</span></div><div class=\"answer-card answer-card-warning\"><strong>注意点</strong><span>まぶたの状態によって適した方法や経過は異なります。効果やリスクは医師に確認してください。</span></div><div class=\"answer-card\"><strong>医師に聞くこと</strong><span>希望する二重幅、元に戻る可能性、腫れや内出血の期間</span></div>";
  messages.append(report);
  document.getElementById("chat-summary")?.removeAttribute("hidden");
}
function addMessage(role, text) { const item = document.createElement("div"); item.className = `chat-message chat-message-${role}`; if (role === "assistant") item.innerHTML = formatAssistantText(text); else item.textContent = text; messages.append(item); messages.scrollTop = messages.scrollHeight; }
function readImage() { const file = imageInput.files?.[0]; return file ? new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); }) : Promise.resolve(null); }
async function sendChat(event) {
  event.preventDefault();
  const text = input.value.trim(); if (!text) return;
  const planType = window.PlanPolicy?.currentPlanType?.() || "free";
  const plan = window.PlanPolicy?.getPlanPolicy?.(planType);
  if (!plan || !window.PlanPolicy.consumeChat(planType)) { status.textContent = plan?.chatLimit === 0 ? "チャット相談は有料プランまたは無料トライアルで利用できます。" : `今月のチャット相談回数（${plan.chatLimit}回）を使い切りました。`; return; }
  const image = await readImage();
  conversation.push({ role: "user", text }); addMessage("user", image ? `${text}\n（顔画像を添付）` : text); input.value = ""; imageInput.value = ""; status.textContent = "回答を生成しています…";
  try { const response = await window.AppAuth.fetch("/api/gemini-chat", { method: "POST", headers: { "Content-Type": "application/json", "X-Meylon-Plan": planType }, body: JSON.stringify({ messages: conversation, image }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "相談に失敗しました。"); conversation.push({ role: "assistant", text: data.message }); addMessage("assistant", data.message); summary.hidden = false; status.textContent = ""; }
  catch (error) { status.textContent = error.message || "相談に失敗しました。"; }
}
addMessage("assistant", "こんにちは。気になる部位や、なりたい印象を教えてください。施術の候補を一緒に整理します。");
if (new URLSearchParams(location.search).get("demo") === "1") addDemoReport();
document.querySelectorAll("[data-prompt]").forEach((button) => button.addEventListener("click", () => { input.value = button.dataset.prompt; input.focus(); }));
document.getElementById("chat-simulate")?.addEventListener("click", () => { location.href = "/app.html#input-title"; });
document.getElementById("chat-summary-close")?.addEventListener("click", () => { summary.hidden = true; });
document.getElementById("chat-form").addEventListener("submit", sendChat);
window.addEventListener("app-authorized", updateAccess); window.addEventListener("storage", updateAccess); updateAccess();
