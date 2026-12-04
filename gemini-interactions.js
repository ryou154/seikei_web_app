async function completeImageInteraction(initial, {
  apiKey,
  signal,
  fetchImpl = fetch,
  pollIntervalMs = 1000,
  timeoutMs = 90000
} = {}) {
  let result = initial;
  const deadline = Date.now() + timeoutMs;
  while (result?.status === "in_progress") {
    if (!result.id) throw new Error("Gemini画像生成の処理IDがありません。");
    if (Date.now() >= deadline) throw new Error("Gemini画像生成がタイムアウトしました。");
    await new Promise((resolve) => setTimeout(resolve, Math.min(pollIntervalMs, deadline - Date.now())));
    const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(result.id)}`, {
      headers: { "x-goog-api-key": apiKey },
      signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data?.error?.message || "Gemini画像生成の結果を取得できませんでした。");
      error.status = response.status;
      throw error;
    }
    result = data;
  }
  if (result?.status === "failed") {
    const error = new Error(result?.error?.message || "Gemini画像生成に失敗しました。");
    error.status = result?.error?.code || 502;
    throw error;
  }
  return result;
}

if (typeof module !== "undefined") module.exports = { completeImageInteraction };
