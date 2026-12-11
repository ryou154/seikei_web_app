const node = (id) => document.getElementById(id);
const yen = (value) => new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }).format(Number(value) || 0);
let salesData = null;
let selectedSalesYear = String(new Date().getFullYear());
let salesRequestId = 0;

function populateYearOptions() {
  const select = node("main-sales-year");
  if (!select || select.options.length) return;
  const current = new Date().getFullYear();
  for (let year = current; year >= 2000; year -= 1) {
    const option = document.createElement("option");
    option.value = String(year);
    option.textContent = year + "年";
    select.append(option);
  }
  select.value = selectedSalesYear;
}

const totalCard = document.createElement("div");
totalCard.className = "sales-metric";
totalCard.innerHTML = "<span>売上総額</span><strong id=\"total-revenue\">--</strong><small>選択年度の実績</small><button class=\"detail-button\" data-detail=\"revenue\" type=\"button\">詳細</button>";
document.querySelector(".usage-metrics-large")?.append(totalCard);

function yearRows() {
  return Array.isArray(salesData?.monthly) ? salesData.monthly : [];
}

function renderMetrics() {
  const totals = salesData?.yearTotals || {};
  const counts = totals.counts || {};
  node("free-count").textContent = Number(counts.free || 0) + Number(counts.trial || 0);
  node("monthly-count").textContent = Number(counts.monthly || 0);
  node("annual-count").textContent = Number(counts.annual || 0);
  node("paid-count").textContent = Number(counts.monthly || 0) + Number(counts.annual || 0);
  node("monthly-revenue").textContent = yen(totals.monthlyRevenue);
  node("annual-revenue").textContent = yen(totals.annualRevenue);
  node("topups").textContent = Number(totals.topups || 0);
  if (node("total-revenue")) node("total-revenue").textContent = yen(totals.totalRevenue);
}

function renderRevenueOverview() {
  if (!salesData) return;
  node("revenue-overview")?.remove();
  const rows = yearRows();
  const maxContracts = Math.max(1, ...rows.map((row) => Number(row.contracts) || 0));
  const maxRevenue = Math.max(1, ...rows.map((row) => Number(row.revenue) || 0));
  const width = 640;
  const height = 240;
  const points = rows.map((row, index) => {
    const x = index * (width / Math.max(rows.length - 1, 1));
    const y = height - ((Number(row.revenue) || 0) / maxRevenue) * 190 - 20;
    return x + "," + y;
  }).join(" ");
  const chartPoints = rows.map((row, index) => {
    const x = index * (width / Math.max(rows.length - 1, 1));
    const y = height - ((Number(row.revenue) || 0) / maxRevenue) * 190 - 20;
    return "<circle cx=\"" + x + "\" cy=\"" + y + "\" r=\"5\" class=\"chart-point\"><title>" + row.month + ": " + yen(row.revenue) + "</title></circle>";
  }).join("");
  const contractBars = rows.map((row) => {
    const contracts = Number(row.contracts) || 0;
    const barHeight = contracts === 0 ? 0 : Math.max(8, contracts / maxContracts * 170);
    return "<div class=\"contract-bar-column\"><strong>" + contracts + "件</strong><div class=\"contract-bar\" style=\"height:" + barHeight + "px\"></div><span>" + Number(row.month.slice(5)) + "月</span></div>";
  }).join("");
  const monthLabels = rows.map((row, index) => {
    const x = index * (width / Math.max(rows.length - 1, 1));
    return "<text x=\"" + x + "\" y=\"" + (height - 3) + "\" text-anchor=\"middle\">" + Number(row.month.slice(5)) + "月</text>";
  }).join("");
  const content = document.createElement("section");
  content.id = "revenue-overview";
  content.className = "revenue-overview";
  content.innerHTML = "<div class=\"revenue-section-heading\"><p class=\"eyebrow\">USER REVENUE</p><h2>" + selectedSalesYear + "年の利用実績</h2><p>実際に登録された契約数と売上を月別に表示します。</p></div><div class=\"combined-chart-grid\"><article class=\"overview-chart-card\"><h3>月別契約数</h3><div class=\"contract-bars\">" + contractBars + "</div></article><article class=\"overview-chart-card\"><h3>月別売上</h3><svg class=\"sales-line-chart\" viewBox=\"0 0 " + width + " " + height + "\" role=\"img\" aria-label=\"" + selectedSalesYear + "年の月別売上グラフ\"><line x1=\"0\" y1=\"" + (height - 20) + "\" x2=\"" + width + "\" y2=\"" + (height - 20) + "\" class=\"chart-axis\"></line><polyline points=\"" + points + "\" class=\"chart-line\"></polyline>" + chartPoints + monthLabels + "</svg></article></div>";
  if (!rows.length) content.innerHTML = "<h2>月別実績</h2><p>実績なし</p>";
  node("admin-content")?.append(content);
}

function renderDetail(type) {
  if (!salesData) return;
  const rows = yearRows();
  const valueFor = (row) => Number(type === "revenue" ? row.revenue : row.contracts) || 0;
  const values = rows.map(valueFor);
  const max = Math.max(1, ...values);
  const width = 560;
  const height = 230;
  const points = values.map((value, index) => {
    const x = index * (width / Math.max(values.length - 1, 1));
    const y = height - (value / max) * 180 - 20;
    return x + "," + y;
  }).join(" ");
  const circles = values.map((value, index) => {
    const x = index * (width / Math.max(values.length - 1, 1));
    const y = height - (value / max) * 180 - 20;
    const label = type === "revenue" ? yen(value) : value + "件";
    return "<circle cx=\"" + x + "\" cy=\"" + y + "\" r=\"6\" class=\"chart-point\"><title>" + rows[index].month + ": " + label + "</title></circle>";
  }).join("");
  const monthLabels = rows.map((row) => "<span>" + Number(row.month.slice(5)) + "月</span>").join("");
  const hasResults = values.some((value) => value > 0);
  node("sales-detail-title").textContent = selectedSalesYear + "年・" + (type === "revenue" ? "月別売上の詳細" : "月別契約数の詳細");
  node("sales-detail-summary").textContent = hasResults ? "選択年度の登録済み実績を表示しています。" : "実績なし";
  node("sales-chart").innerHTML = "<svg class=\"sales-line-chart\" viewBox=\"0 0 " + width + " " + height + "\" role=\"img\" aria-label=\"" + selectedSalesYear + "年の月別推移グラフ\"><line x1=\"0\" y1=\"" + (height - 20) + "\" x2=\"" + width + "\" y2=\"" + (height - 20) + "\" class=\"chart-axis\"></line><polyline points=\"" + points + "\" class=\"chart-line\"></polyline>" + circles + "</svg><div class=\"detail-month-labels\">" + monthLabels + "</div>";
  node("sales-detail-dialog").showModal();
}

async function loadSales(year) {
  selectedSalesYear = String(year || selectedSalesYear);
  const requestId = ++salesRequestId;
  node("sales-status").textContent = "読み込み中です。";
  const response = await window.AppAuth.fetch("/api/admin/sales?year=" + encodeURIComponent(selectedSalesYear));
  const data = await response.json();
  if (requestId !== salesRequestId) return;
  if (!response.ok) throw new Error(data.error || "売上を読み込めませんでした。");
  salesData = data;
  salesData.monthly = Array.isArray(data.monthly) ? data.monthly : [];
  salesData.yearTotals = data.yearTotals || {
    counts: data.counts || {},
    monthlyRevenue: data.monthlyRevenue || 0,
    annualRevenue: data.annualRevenue || 0,
    topups: data.topups || 0,
    totalRevenue: Number(data.monthlyRevenue || 0) + Number(data.annualRevenue || 0) + Number(data.topupRevenue || 0)
  };
  renderMetrics();
  node("sales-note").textContent = data.note || "";
  const hasResults = salesData.monthly.some((row) => Number(row.contracts) > 0 || Number(row.revenue) > 0);
  node("sales-status").textContent = hasResults ? "集計を読み込みました。" : "実績なし";
  if (node("main-sales-year")) node("main-sales-year").value = selectedSalesYear;
  renderRevenueOverview();
}

populateYearOptions();
node("main-sales-year")?.addEventListener("change", (event) => {
  loadSales(event.target.value).catch((error) => {
    node("sales-status").textContent = error.message;
    node("sales-status").dataset.error = "true";
  });
});
document.querySelectorAll(".detail-button").forEach((button) => {
  button.addEventListener("click", () => renderDetail(button.dataset.detail));
});
window.addEventListener("app-authorized", () => loadSales(selectedSalesYear).catch((error) => {
  node("sales-status").textContent = error.message;
  node("sales-status").dataset.error = "true";
}));
if (window.AppAuth?.uid) {
  loadSales(selectedSalesYear).catch((error) => {
    node("sales-status").textContent = error.message;
    node("sales-status").dataset.error = "true";
  });
}


