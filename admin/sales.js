const node = (id) => document.getElementById(id); const yen = (value) => new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }).format(value || 0); let salesData;
function renderDetail(type, year = "2026") { const dialog = node("sales-detail-dialog"); let picker = node("sales-year-picker"); if (!picker) { picker = document.createElement("div"); picker.id = "sales-year-picker"; picker.className = "sales-year-picker"; picker.innerHTML = Array.from({ length: new Date().getFullYear() - 1999 }, (_, index) => new Date().getFullYear() - index).map((value) => `<button type="button" data-year="${value}">${value}年</button>`).join(""); node("sales-detail-title").after(picker); picker.addEventListener("click", (event) => { const button = event.target.closest("button[data-year]"); if (button) renderDetail(dialog.dataset.detail || type, button.dataset.year); }); } picker.querySelectorAll("button").forEach((button) => button.classList.toggle("is-selected", button.dataset.year === String(year))); dialog.dataset.detail = type; const rows = (salesData.monthly || []).filter((row) => row.month.startsWith(year)); node("sales-detail-title").textContent = type === "revenue" ? "月別売上の詳細" : "月別契約数の詳細"; node("sales-detail-summary").textContent = rows.some(row => Number(type === "revenue" ? row.revenue : row.contracts)) ? "登録済みの契約データを集計しています。" : "実績なし"; const values = rows.map((row) => type === "revenue" ? row.revenue : row.contracts); const max = Math.max(...values, 1); const width = 560; const height = 230; const points = values.map((value, index) => `${index * (width / Math.max(values.length - 1, 1))},${height - (value / max) * 180 - 20}`).join(" "); node("sales-chart").innerHTML = rows.length ? `<svg class="sales-line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="月別推移グラフ"><line x1="0" y1="${height - 20}" x2="${width}" y2="${height - 20}" class="chart-axis"></line><polyline points="${points}" class="chart-line"></polyline>${values.map((value, index) => { const x = index * (width / Math.max(values.length - 1, 1)); const y = height - (value / max) * 180 - 20; return `<circle cx="${x}" cy="${y}" r="6" class="chart-point"><title>${rows[index].month}: ${type === "revenue" ? yen(value) : `${value}件`}</title></circle>`; }).join("")}</svg>` : "<p>実績なし</p>"; dialog.showModal(); }
async function loadSales() { const response = await window.AppAuth.fetch("/api/admin/sales"); const data = await response.json(); if (!response.ok) throw new Error(data.error || "売上を読み込めませんでした。"); salesData = { ...data, counts: data.counts || {}, monthly: data.monthly || [] }; node("free-count").textContent = Number(salesData.counts.free || 0) + Number(salesData.counts["trial-monthly"] || 0) + Number(salesData.counts["trial-annual"] || 0) + Number(salesData.counts.trial || 0); node("monthly-count").textContent = salesData.counts.monthly || 0; node("annual-count").textContent = salesData.counts.annual || 0; node("paid-count").textContent = Number(salesData.counts.monthly || 0) + Number(salesData.counts.annual || 0); node("monthly-revenue").textContent = yen(salesData.monthlyRevenue); node("annual-revenue").textContent = yen(salesData.annualRevenue); node("topups").textContent = salesData.topups || 0; node("sales-note").textContent = data.note || ""; node("sales-status").textContent = Object.values(salesData.counts).some(Number) || Number(salesData.monthlyRevenue) || Number(salesData.annualRevenue) || Number(salesData.topups) ? "集計を読み込みました。" : "実績なし"; }
const metricLabels = ["無料・トライアル契約数", "月額プラン契約数", "年額プラン契約数", "有料プラン利用者数", "月額プラン売上", "年額プラン売上", "追加購入数"];
document.querySelectorAll(".sales-metric > span").forEach((span, index) => { if (metricLabels[index]) span.textContent = metricLabels[index]; });
const totalCard = document.createElement("div"); totalCard.className = "sales-metric"; totalCard.innerHTML = "<span>売上総額</span><strong id=\"total-revenue\">--</strong><small>月額・年額・追加購入</small><button class=\"detail-button\" data-detail=\"revenue\" type=\"button\">詳細</button>"; document.querySelector(".usage-metrics-large")?.append(totalCard);
const totalObserver = new MutationObserver(() => { const monthly = Number(String(node("monthly-revenue")?.textContent || "0").replace(/[^0-9]/g, "")); const annual = Number(String(node("annual-revenue")?.textContent || "0").replace(/[^0-9]/g, "")); const topups = Number(salesData?.topupRevenue || 0); if (node("total-revenue")) node("total-revenue").textContent = yen(monthly + annual + topups); });
[
  node("monthly-revenue"), node("annual-revenue"), node("topups")
].forEach((target) => target && totalObserver.observe(target, { childList: true, characterData: true, subtree: true }));
function renderRevenueOverview() { if (!salesData || node("revenue-overview")) return; const rows = salesData.monthly || []; const maxContracts = Math.max(...rows.map((row) => row.contracts), 1); const maxRevenue = Math.max(...rows.map((row) => row.revenue), 1); const width = 640; const height = 240; const points = rows.map((row, index) => `${index * (width / Math.max(rows.length - 1, 1))},${height - (row.revenue / maxRevenue) * 190 - 20}`).join(" "); const content = document.createElement("section"); content.id = "revenue-overview"; content.className = "revenue-overview"; content.innerHTML = `<div class="revenue-section-heading"><p class="eyebrow">USER REVENUE</p><h2>利用者からの売上</h2><p>契約数とプラン別売上を同じ画面で確認できます。</p></div><div class="combined-chart-grid"><article class="overview-chart-card"><h3>月別契約数</h3><div class="contract-bars">${rows.map((row) => `<div class="contract-bar-column"><strong>${row.contracts}件</strong><div class="contract-bar" style="height:${Math.max(8, row.contracts / maxContracts * 170)}px"></div><span>${row.month.slice(5)}月</span></div>`).join("")}</div></article><article class="overview-chart-card"><h3>プラン別売上の推移</h3><svg class="sales-line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="プラン別売上の折れ線グラフ"><line x1="0" y1="${height - 20}" x2="${width}" y2="${height - 20}" class="chart-axis"></line><polyline points="${points}" class="chart-line"></polyline>${rows.map((row, index) => { const x = index * (width / Math.max(rows.length - 1, 1)); const y = height - (row.revenue / maxRevenue) * 190 - 20; return `<circle cx="${x}" cy="${y}" r="5" class="chart-point"></circle><text x="${x}" y="${height - 3}" text-anchor="middle">${row.month.slice(5)}月</text>`; }).join("")}</svg><div class="chart-values">${rows.map((row) => `<span>${yen(row.revenue)}</span>`).join("")}</div></article></div>`; if (!rows.length) content.innerHTML = "<h2>月別実績</h2><p>実績なし</p>"; node("admin-content")?.append(content); }
document.querySelectorAll(".detail-button").forEach((button) => button.addEventListener("click", () => renderDetail(button.dataset.detail)));
window.addEventListener("app-authorized", () => loadSales().then(renderRevenueOverview).catch((error) => { node("sales-status").textContent = error.message; node("sales-status").dataset.error = "true"; })); if (window.AppAuth?.uid) loadSales().then(renderRevenueOverview).catch((error) => { node("sales-status").textContent = error.message; });
// 年度一覧を、クリックで開くドロップダウンへ変換する。
function setupYearDropdown() {
  const picker = node("sales-year-picker");
  if (!picker || picker.dataset.dropdownReady === "true") return;
  const buttons = [...picker.querySelectorAll("button[data-year]")];
  if (!buttons.length) return;
  picker.dataset.dropdownReady = "true";
  const selected = buttons.find((button) => button.classList.contains("is-selected")) || buttons[0];
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "sales-year-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.innerHTML = `${selected.textContent}<span aria-hidden="true"></span>`;
  const options = document.createElement("div");
  options.className = "sales-year-options";
  options.setAttribute("role", "listbox");
  options.hidden = true;
  buttons.forEach((button) => options.append(button));
  picker.replaceChildren(trigger, options);
  trigger.addEventListener("click", () => { options.hidden = !options.hidden; trigger.setAttribute("aria-expanded", String(!options.hidden)); });
  options.addEventListener("click", (event) => { const button = event.target.closest("button[data-year]"); if (!button) return; options.hidden = true; trigger.setAttribute("aria-expanded", "false"); trigger.firstChild.textContent = button.textContent; });
}
new MutationObserver(setupYearDropdown).observe(document.body, { childList: true, subtree: true });
document.addEventListener("click", (event) => {
  const picker = node("sales-year-picker");
  if (!picker || picker.contains(event.target)) return;
  const options = picker.querySelector(".sales-year-options");
  const trigger = picker.querySelector(".sales-year-trigger");
  if (options && !options.hidden) options.hidden = true;
  trigger?.setAttribute("aria-expanded", "false");
});
const detailChart = node("sales-chart");
if (detailChart) new MutationObserver(() => {
  if (!salesData || detailChart.querySelector(".detail-month-labels")) return;
  const selected = node("sales-year-picker")?.querySelector("button.is-selected")?.dataset.year || "2026";
  const rows = (salesData.monthly || []).filter((row) => row.month.startsWith(selected));
  if (!rows.length) return;
  const labels = document.createElement("div");
  labels.className = "detail-month-labels";
  labels.innerHTML = rows.map((row) => `<span>${Number(row.month.slice(5))}月</span>`).join("");
  detailChart.append(labels);
}).observe(detailChart, { childList: true });

// 年度選択を売上管理画面本体にも配置し、カードと詳細グラフを連動させる。
let selectedSalesYear = String(new Date().getFullYear());
const originalRenderDetail = renderDetail;
renderDetail = (type, year = selectedSalesYear) => { selectedSalesYear = String(year); const currentRows = salesData?.monthly; if (salesData?._allMonthly) salesData.monthly = salesData._allMonthly; originalRenderDetail(type, selectedSalesYear); if (salesData?._allMonthly) salesData.monthly = currentRows; };
function setupMainYearSelector() {
  if (!salesData || node("main-sales-year")) return;
  salesData._allMonthly = [...(salesData.monthly || [])];
  salesData.monthly = salesData._allMonthly.filter((row) => row.month.startsWith(selectedSalesYear));
  const wrapper = document.createElement("div");
  wrapper.className = "main-sales-year-picker";
  wrapper.innerHTML = `<label for="main-sales-year">表示年度</label><select id="main-sales-year">${Array.from({ length: new Date().getFullYear() - 1999 }, (_, index) => { const year = new Date().getFullYear() - index; return `<option value="${year}">${year}年</option>`; }).join("")}</select>`;
  node("sales-status")?.after(wrapper);
  const select = node("main-sales-year");
  select.value = selectedSalesYear;
  select.addEventListener("change", () => { selectedSalesYear = select.value; salesData.monthly = salesData._allMonthly.filter((row) => row.month.startsWith(selectedSalesYear)); node("revenue-overview")?.remove(); renderRevenueOverview(); });

  node("revenue-overview")?.remove();
  renderRevenueOverview();
}
const yearSetupTimer = setInterval(() => { if (salesData) { setupMainYearSelector(); clearInterval(yearSetupTimer); } }, 100);
