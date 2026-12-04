const node = (id) => document.getElementById(id); const yen = (value) => new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }).format(value || 0); let salesData;
function renderDetail(type, year = "2026") { const dialog = node("sales-detail-dialog"); let picker = node("sales-year-picker"); if (!picker) { picker = document.createElement("div"); picker.id = "sales-year-picker"; picker.className = "sales-year-picker"; picker.innerHTML = Array.from({ length: new Date().getFullYear() - 1999 }, (_, index) => new Date().getFullYear() - index).map((value) => `<button type="button" data-year="${value}">${value}年</button>`).join(""); node("sales-detail-title").after(picker); picker.addEventListener("click", (event) => { const button = event.target.closest("button[data-year]"); if (button) renderDetail(dialog.dataset.detail || type, button.dataset.year); }); } picker.querySelectorAll("button").forEach((button) => button.classList.toggle("is-selected", button.dataset.year === String(year))); dialog.dataset.detail = type; const rows = (salesData.monthly || []).filter((row) => row.month.startsWith(year)); node("sales-detail-title").textContent = type === "revenue" ? "月別売上の詳細" : "月別契約数の詳細"; node("sales-detail-summary").textContent = salesData.demo ? "デモデータを表示しています。丸い点にカーソルを合わせると値を確認できます。" : "登録済みの契約データを集計しています。"; const values = rows.map((row) => type === "revenue" ? row.revenue : row.contracts); const max = Math.max(...values, 1); const width = 560; const height = 230; const points = values.map((value, index) => `${index * (width / Math.max(values.length - 1, 1))},${height - (value / max) * 180 - 20}`).join(" "); node("sales-chart").innerHTML = rows.length ? `<svg class="sales-line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="月別推移グラフ"><line x1="0" y1="${height - 20}" x2="${width}" y2="${height - 20}" class="chart-axis"></line><polyline points="${points}" class="chart-line"></polyline>${values.map((value, index) => { const x = index * (width / Math.max(values.length - 1, 1)); const y = height - (value / max) * 180 - 20; return `<circle cx="${x}" cy="${y}" r="6" class="chart-point"><title>${rows[index].month}: ${type === "revenue" ? yen(value) : `${value}件`}</title></circle>`; }).join("")}</svg>` : "<p>この年度のデータはありません。</p>"; dialog.showModal(); }
async function loadSales() { const response = await window.AppAuth.fetch("/api/admin/sales"); const data = await response.json(); if (!response.ok) throw new Error(data.error || "売上を読み込めませんでした。"); const empty = Object.values(data.counts || {}).every((value) => !Number(value)); salesData = empty ? { ...data, demo: true, counts: { free: 18, trial: 4, monthly: 8, annual: 4 }, monthlyRevenue: 12000, annualRevenue: 60000, topups: 6, monthly: [{ month: "2026-06", contracts: 2, revenue: 3000 }, { month: "2026-07", contracts: 4, revenue: 6000 }, { month: "2026-08", contracts: 5, revenue: 7500 }, { month: "2026-09", contracts: 7, revenue: 10500 }, { month: "2026-10", contracts: 9, revenue: 13500 }, { month: "2026-11", contracts: 12, revenue: 33000 }] } : data; node("free-count").textContent = Number(salesData.counts.free || 0) + Number(salesData.counts.trial || 0); node("monthly-count").textContent = salesData.counts.monthly || 0; node("annual-count").textContent = salesData.counts.annual || 0; node("paid-count").textContent = Number(salesData.counts.monthly || 0) + Number(salesData.counts.annual || 0); node("monthly-revenue").textContent = yen(salesData.monthlyRevenue); node("annual-revenue").textContent = yen(salesData.annualRevenue); node("topups").textContent = salesData.topups || 0; node("sales-note").textContent = salesData.demo ? "デモデータを表示中です。決済連携後は実績に置き換わります。" : data.note || ""; node("sales-status").textContent = "集計を読み込みました。"; }
const metricLabels = ["無料・トライアル契約数", "月額プラン契約数", "年額プラン契約数", "有料プラン利用者数", "月額プラン売上", "年額プラン売上", "追加購入数"];
document.querySelectorAll(".sales-metric > span").forEach((span, index) => { if (metricLabels[index]) span.textContent = metricLabels[index]; });
const totalCard = document.createElement("div"); totalCard.className = "sales-metric"; totalCard.innerHTML = "<span>売上総額</span><strong id=\"total-revenue\">--</strong><small>月額・年額・追加購入</small><button class=\"detail-button\" data-detail=\"revenue\" type=\"button\">詳細</button>"; document.querySelector(".usage-metrics-large")?.append(totalCard);
const totalObserver = new MutationObserver(() => { const monthly = Number(String(node("monthly-revenue")?.textContent || "0").replace(/[^0-9]/g, "")); const annual = Number(String(node("annual-revenue")?.textContent || "0").replace(/[^0-9]/g, "")); const topups = Number(node("topups")?.textContent || 0) * 580; if (node("total-revenue")) node("total-revenue").textContent = yen(monthly + annual + topups); });
[
  node("monthly-revenue"), node("annual-revenue"), node("topups")
].forEach((target) => target && totalObserver.observe(target, { childList: true, characterData: true, subtree: true }));
function renderRevenueOverview() { if (!salesData || node("revenue-overview")) return; const rows = salesData.monthly || []; const maxContracts = Math.max(...rows.map((row) => row.contracts), 1); const maxRevenue = Math.max(...rows.map((row) => row.revenue), 1); const width = 640; const height = 240; const points = rows.map((row, index) => `${index * (width / Math.max(rows.length - 1, 1))},${height - (row.revenue / maxRevenue) * 190 - 20}`).join(" "); const clinic = [{ month: "6月", commission: 18000, ads: 8000 }, { month: "7月", commission: 26000, ads: 10000 }, { month: "8月", commission: 32000, ads: 12000 }, { month: "9月", commission: 41000, ads: 12000 }, { month: "10月", commission: 48000, ads: 15000 }, { month: "11月", commission: 56000, ads: 18000 }]; const clinicTotal = clinic.reduce((sum, row) => sum + row.commission + row.ads, 0); const content = document.createElement("section"); content.id = "revenue-overview"; content.className = "revenue-overview"; content.innerHTML = `<div class="revenue-section-heading"><p class="eyebrow">USER REVENUE</p><h2>利用者からの売上</h2><p>契約数とプラン別売上を同じ画面で確認できます。</p></div><div class="combined-chart-grid"><article class="overview-chart-card"><h3>月別契約数</h3><div class="contract-bars">${rows.map((row) => `<div class="contract-bar-column"><strong>${row.contracts}件</strong><div class="contract-bar" style="height:${Math.max(8, row.contracts / maxContracts * 170)}px"></div><span>${row.month.slice(5)}月</span></div>`).join("")}</div></article><article class="overview-chart-card"><h3>プラン別売上の推移</h3><svg class="sales-line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="プラン別売上の折れ線グラフ"><line x1="0" y1="${height - 20}" x2="${width}" y2="${height - 20}" class="chart-axis"></line><polyline points="${points}" class="chart-line"></polyline>${rows.map((row, index) => { const x = index * (width / Math.max(rows.length - 1, 1)); const y = height - (row.revenue / maxRevenue) * 190 - 20; return `<circle cx="${x}" cy="${y}" r="5" class="chart-point"></circle><text x="${x}" y="${height - 3}" text-anchor="middle">${row.month.slice(5)}月</text>`; }).join("")}</svg><div class="chart-values">${rows.map((row) => `<span>${yen(row.revenue)}</span>`).join("")}</div></article></div><div class="revenue-section-heading clinic-revenue-heading"><p class="eyebrow">CLINIC REVENUE · DEMO</p><h2>クリニックからの収益（仮画面）</h2><p>予約・新規顧客の成果報酬と、追加広告費を利用者課金とは分けて管理します。単価は仮設定です。</p></div><div class="clinic-revenue-summary"><div><span>成果報酬</span><strong>${yen(clinic.reduce((sum, row) => sum + row.commission, 0))}</strong><small>予約・新規顧客の獲得分</small></div><div><span>追加広告費</span><strong>${yen(clinic.reduce((sum, row) => sum + row.ads, 0))}</strong><small>掲載・広告枠の仮売上</small></div><div><span>クリニック収益合計</span><strong>${yen(clinicTotal)}</strong><small>実決済連携前のデモ値</small></div></div><article class="overview-chart-card clinic-chart-card"><h3>クリニック収益の月別内訳</h3><div class="clinic-revenue-table">${clinic.map((row) => `<div><span>${row.month}</span><strong>${yen(row.commission)}</strong><strong>${yen(row.ads)}</strong><b>${yen(row.commission + row.ads)}</b></div>`).join("")}<div class="clinic-table-head"><span>月</span><span>成果報酬</span><span>広告費</span><span>合計</span></div></div></article>`; node("admin-content")?.append(content); }
document.querySelectorAll(".detail-button").forEach((button) => button.addEventListener("click", () => renderDetail(button.dataset.detail)));
window.addEventListener("app-authorized", () => loadSales().then(renderRevenueOverview).catch((error) => { node("sales-status").textContent = error.message; node("sales-status").dataset.error = "true"; })); if (window.AppAuth?.uid) loadSales().then(renderRevenueOverview).catch((error) => { node("sales-status").textContent = error.message; });
const revenueRootObserver = new MutationObserver(() => { const summary = document.querySelector("#revenue-overview .clinic-revenue-summary"); if (!summary || summary.querySelector(".clinic-listing-fee")) return; const card = document.createElement("div"); card.className = "clinic-listing-fee"; card.innerHTML = "<span>掲載費用</span><strong>￥300,000</strong><small>クリニック掲載時の初期費用（仮設定）</small>"; summary.prepend(card); });
const adminContent = node("admin-content"); if (adminContent) revenueRootObserver.observe(adminContent, { childList: true, subtree: true });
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
function rowsForSelectedYear() { return (salesData?.monthly || []).filter((row) => row.month.startsWith(selectedSalesYear)); }
function updateYearSummary() {
  if (!salesData?.demo) return;
  const rows = rowsForSelectedYear();
  const contracts = rows.reduce((sum, row) => sum + Number(row.contracts || 0), 0);
  const revenue = rows.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
  node("free-count").textContent = contracts;
  node("monthly-count").textContent = contracts;
  node("annual-count").textContent = 0;
  node("paid-count").textContent = contracts;
  node("monthly-revenue").textContent = yen(revenue);
  node("annual-revenue").textContent = yen(0);
  node("sales-status").textContent = `${selectedSalesYear}年の集計を表示しています。`;
}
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
  select.addEventListener("change", () => { selectedSalesYear = select.value; salesData.monthly = salesData._allMonthly.filter((row) => row.month.startsWith(selectedSalesYear)); updateYearSummary(); node("revenue-overview")?.remove(); renderRevenueOverview(); });
  updateYearSummary();
  node("revenue-overview")?.remove();
  renderRevenueOverview();
}
const yearSetupTimer = setInterval(() => { if (salesData) { setupMainYearSelector(); clearInterval(yearSetupTimer); } }, 100);
