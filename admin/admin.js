const content = document.getElementById("admin-content");
const status = document.getElementById("admin-status");
const page = document.body;
const sidebarToggle = document.getElementById("admin-sidebar-toggle");
const sidebarOverlay = document.getElementById("admin-sidebar-overlay");
function showStatus(message, error = false) { if (!status) return; status.textContent = message; status.dataset.error = String(error); }
async function initializeAdmin() {
  if (!window.AppAuth?.uid) return;
  try {
    const response = await window.AppAuth.fetch("/api/admin/session");
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.admin !== true) throw new Error(data.error || "管理者権限がありません。");
    page.style.visibility = "visible";
    if (content) content.hidden = false;
    showStatus(`${data.email || "管理者"} でログインしています。`);
  } catch (error) { showStatus(error.message || "管理画面を開けませんでした。", true); }
}
document.getElementById("admin-logout")?.addEventListener("click", () => window.AppAuth?.logout());
function setSidebarOpen(open) { page.classList.toggle("sidebar-open", open); sidebarToggle?.setAttribute("aria-expanded", String(open)); if (sidebarOverlay) sidebarOverlay.hidden = !open; }
document.querySelectorAll(".admin-sidebar-link").forEach((link) => link.addEventListener("click", () => { document.querySelectorAll(".admin-sidebar-link").forEach((item) => item.classList.remove("is-active")); link.classList.add("is-active"); setSidebarOpen(false); }));
window.addEventListener("app-authorized", initializeAdmin);
if (window.AppAuth?.uid) initializeAdmin();
