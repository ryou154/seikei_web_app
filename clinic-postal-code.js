export function normalizePostalCode(value) {
  const code = String(value || "")
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/^〒\s*/, "")
    .replace(/[\s\-－ー‐‑–—]/g, "");
  if (!/^\d{7}$/.test(code))
    throw Error("郵便番号を7桁で入力してください（例：530-0017）。");
  return code;
}
export function postalAddresses(data) {
  if (data?.status !== 200)
    throw Error("住所を検索できませんでした。時間をおいて再試行してください。");
  return [
    ...new Set(
      (Array.isArray(data.results) ? data.results : [])
        .slice(0, 100)
        .map((row) =>
          [
            row.address1,
            row.address2,
            row.address3 === "以下に掲載がない場合" ? "" : row.address3,
          ]
            .filter((v) => typeof v === "string")
            .join(""),
        )
        .filter(Boolean),
    ),
  ];
}
export function setupPostalSearch(doc, request = fetch) {
  const input = doc.getElementById("clinic-postal-code"),
    address = doc.getElementById("clinic-address"),
    button = doc.getElementById("postal-search");
  if (!input || !address || !button) return;
  const status = doc.getElementById("postal-search-status"),
    choices = doc.getElementById("postal-candidates"),
    label = doc.getElementById("postal-candidates-label");
  let controller,
    version = 0,
    loadedCode = "";
  async function search() {
    const current = ++version;
    controller?.abort();
    label.hidden = true;
    choices.replaceChildren();
    button.disabled = false;
    let code;
    try {
      code = normalizePostalCode(input.value);
    } catch (e) {
      status.textContent = e.message;
      return;
    }
    const activeController = new AbortController();
    controller = activeController;
    const signal = activeController.signal,
      timer = setTimeout(() => activeController.abort(), 8000);
    button.disabled = true;
    status.textContent = "住所を検索しています…";
    try {
      const response = await request(
        "https://zipcloud.ibsnet.co.jp/api/search?zipcode=" +
          code +
          "&limit=100",
        { signal, credentials: "omit", referrerPolicy: "no-referrer" },
      );
      if (!response.ok)
        throw Error(
          "検索サービスに接続できませんでした。住所は手入力もできます。",
        );
      const rows = postalAddresses(await response.json());
      if (current !== version || normalizePostalCode(input.value) !== code)
        return;
      if (!rows.length) {
        status.textContent =
          "該当する住所が見つかりませんでした。郵便番号を確認するか、住所を手入力してください。";
        return;
      }
      loadedCode = code;
      input.value = code.slice(0, 3) + "-" + code.slice(3);
      if (rows.length === 1 && !address.value.trim()) {
        address.value = rows[0];
        status.textContent =
          "住所を入力しました。続けて番地・建物名・階数を入力してください。";
      } else {
        const blank = doc.createElement("option");
        blank.value = "";
        blank.textContent = "住所を選択してください";
        choices.append(blank);
        rows.forEach((row) => {
          const option = doc.createElement("option");
          option.value = row;
          option.textContent = row;
          choices.append(option);
        });
        label.hidden = false;
        status.textContent = address.value.trim()
          ? "住所が入力済みです。候補を選ぶと住所を置き換えます。"
          : "該当する住所を選択してください。";
      }
    } catch (e) {
      if (current === version)
        status.textContent =
          e.name === "AbortError"
            ? "検索がタイムアウトしました。再度検索するか、住所を手入力してください。"
            : e.name === "TypeError"
              ? "検索サービスに接続できませんでした。住所は手入力もできます。"
              : e.message;
    } finally {
      clearTimeout(timer);
      if (current === version) button.disabled = false;
    }
  }
  input.addEventListener("input", () => {
    version++;
    controller?.abort();
    button.disabled = false;
    label.hidden = true;
    status.textContent = "";
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (!button.disabled) void search();
    }
  });
  button.addEventListener("click", () => void search());
  choices.addEventListener("change", () => {
    try {
      if (loadedCode !== normalizePostalCode(input.value) || !choices.value)
        return;
    } catch {
      return;
    }
    address.value = choices.value;
    status.textContent = "続けて番地・建物名・階数を入力してください。";
  });
  return { search };
}
if (typeof document !== "undefined") setupPostalSearch(document);
