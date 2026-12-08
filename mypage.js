const status = document.getElementById("mypage-status");
const content = document.getElementById("app-content");
const byId = (id) => document.getElementById(id);
let busy = false;
let profileEditing = false;
function renderPlanStatus() { const type = window.PlanPolicy?.currentPlanType?.() || "free"; const labels = { free: "無料プラン", trial: "無料トライアル", monthly: "月額プラン", annual: "年額プラン" }; const plan = window.PlanPolicy?.getSubscription?.() || {}; const ends = Number(plan.endsAt) || 0; const cancelled = Boolean(plan.cancelled); byId("mypage-plan-name").textContent = labels[type]; byId("mypage-plan-ends").textContent = ends ? new Date(ends).toLocaleDateString("ja-JP") : "期限なし"; byId("mypage-plan-status").textContent = cancelled ? "次回更新停止済み" : "利用中"; byId("mypage-plan-cancel").disabled = type === "free" || cancelled; if (byId("mypage-plan-add")) byId("mypage-plan-add").disabled = type === "free"; }
async function renderPlanUsage() { try { let data = await window.PlanPolicy?.getServerUsage?.(); if (!data) return; if (window.PlanPolicy.isPaidPlan(data.planType)) { await window.PlanPolicy.migrateServerTopups(); data = await window.PlanPolicy.getServerUsage(); } byId("mypage-plan-usage").textContent = `利用数：${data.usage.simulations || 0}/${data.limit}回 / 追加残数：${data.usage.bonusSimulations || 0}回`; } catch { byId("mypage-plan-usage").textContent = "利用状況を確認できませんでした。再読み込みしてください。"; } }

function setStatus(id, message, isError = false) {
  const target = byId(id);
  target.textContent = message;
  target.dataset.error = String(isError);
}

function providersFor(user) {
  return new Set((user.providerData || []).map((provider) => provider.providerId));
}

function safeAuthMessage(error) {
  const messages = {
    "auth/wrong-password": "現在のパスワードを確認してください。",
    "auth/invalid-credential": "認証情報を確認してください。もう一度お試しください。",
    "auth/weak-password": "新しいパスワードは8文字以上にしてください。",
    "auth/password-does-not-meet-requirements": "新しいパスワードが条件を満たしていません。",
    "auth/requires-recent-login": "再認証が必要です。もう一度ログインしてください。",
    "auth/popup-closed-by-user": "再認証画面が閉じられました。もう一度お試しください。",
    "auth/popup-blocked": "ポップアップを許可して、もう一度お試しください。",
    "auth/network-request-failed": "通信できませんでした。接続を確認してください。",
    "auth/too-many-requests": "操作回数が多いため、少し待ってからお試しください。"
  };
  return messages[error?.code] || "操作を完了できませんでした。入力内容と通信状態を確認してください。";
}

async function request(path, options = {}) {
  const response = await window.AppAuth.fetch(path, {
    ...options,
    cache: "no-store",
    headers: options.body ? { "Content-Type": "application/json" } : options.headers
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("通信に失敗しました。ページを再読み込みして再試行してください。");
  return data;
}

function setBusy(button, value) {
  busy = value;
  button.disabled = value;
}

function setProfileEditing(value) {
  profileEditing = value;
  const form = byId("profile-form");
  form?.classList.toggle("is-editing", value);
  for (const field of form?.querySelectorAll("input") || []) {
    field.disabled = !value;
  }
  const save = form?.querySelector('button[type="submit"]');
  if (save) save.hidden = !value;
  const edit = byId("profile-edit-button");
  if (edit) {
    edit.textContent = value ? "編集を終了" : "プロフィールを編集";
    edit.setAttribute("aria-pressed", String(value));
  }
  const hint = byId("profile-edit-hint");
  if (hint) hint.hidden = !value;
}

function iconStorageKey(uid) { return `meylon-profile-icon:${uid}`; }
function phoneStorageKey(uid) { return `meylon-profile-phone:${uid}`; }

function renderProfileIcon(dataUrl, displayName = "") {
  const preview = byId("profile-icon-preview");
  const avatar = byId("mypage-avatar");
  const name = byId("profile-display-name");
  if (name) name.textContent = displayName.trim() || "ユーザー名";
  for (const target of [preview, avatar]) {
    if (!target) continue;
    target.replaceChildren();
    if (dataUrl) {
      const image = document.createElement("img");
      image.src = dataUrl;
      image.alt = "プロフィールアイコン";
      target.append(image);
    } else target.textContent = (displayName.trim()[0] || "M").toUpperCase();
  }
}

async function loadSavedData() {
  setStatus("data-status", "保存データを読み込んでいます…");
  try {
    const [settings, history] = await Promise.all([
      request("/api/account/settings"), request("/api/account/history")
    ]);
    const entries = Array.isArray(history.entries) ? history.entries : [];
    byId("settings-count").textContent = settings.settings ? "保存あり" : "保存なし";
    byId("history-count").textContent = String(entries.length);
    byId("image-count").textContent = `${window.MypageModel.imageCount(entries)}枚`;
    setStatus("data-status", "保存データを更新しました。");
    return true;
  } catch (error) {
    setStatus("data-status", error.message, true);
    return false;
  }
}

function waitForAuthClient() {
  if (window.AppAuth?.firebaseAuth && window.AppAuth?.firebaseSdk) return Promise.resolve(window.AppAuth);
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      window.removeEventListener("auth-state-changed", check);
      reject(new Error("認証機能を読み込めませんでした。"));
    }, 15000);
    function check() {
      if (!window.AppAuth?.firebaseAuth || !window.AppAuth?.firebaseSdk) return;
      window.clearTimeout(timeout);
      window.removeEventListener("auth-state-changed", check);
      resolve(window.AppAuth);
    }
    window.addEventListener("auth-state-changed", check);
    check();
  });
}

async function showUser(user) {
  if (!user || !window.AppAuth?.uid) return;
  if (!window.AppAuth?.uid || user.uid !== window.AppAuth.uid) return;
  const providers = providersFor(user);
  const isGoogle = providers.has("google.com");
    const hasPassword = window.MypageModel.usesPassword(user.providerData);
  byId("display-name").value = user.displayName || "";
  let savedPhone = "";
  try { savedPhone = localStorage.getItem(phoneStorageKey(user.uid)) || ""; } catch { /* storage may be unavailable */ }
  byId("phone-number").value = savedPhone;
  let savedIcon = null;
  try { savedIcon = localStorage.getItem(iconStorageKey(user.uid)); } catch { /* storage may be unavailable */ }
  renderProfileIcon(savedIcon, user.displayName || "");
  byId("account-email").value = user.email || "";
  byId("profile-user-id").value = user.uid || "";
  content.hidden = false;
  renderPlanStatus();
  renderPlanUsage();
  if (!byId("mypage-plan-add")) byId("mypage-plan-cancel")?.insertAdjacentHTML("afterend", "<button id=\"mypage-plan-add\" class=\"sub-button\" type=\"button\">決済前テスト：15回追加（580円）</button>");
  const addButton = byId("mypage-plan-add");
  if (addButton && !addButton.dataset.handlerAttached) {
    addButton.dataset.handlerAttached = "true";
    addButton.addEventListener("click", async () => {
      const message = byId("mypage-plan-message");
      addButton.disabled = true;
      try {
        await window.PlanPolicy.initialize();
        const type = window.PlanPolicy.currentPlanType();
        if (type === "free") {
          message.textContent = "追加シミュレーションは有料プランで利用できます。";
          return;
        }
        await window.PlanPolicy.migrateServerTopups();
        const result = await window.PlanPolicy.addServerBonusSimulations();
        await renderPlanUsage();
        message.textContent = `決済前テストとして15回付与しました。追加残数：${result.bonusSimulations}回`;
      } catch (error) {
        message.textContent = error.message || "追加回数を保存できませんでした。再読み込みしてお試しください。";
      } finally {
        renderPlanStatus();
      }
    });
  }
  renderPlanStatus();
  setProfileEditing(false);
  status.textContent = "マイページを読み込みました。";
}

async function initialize() {
  try {
    const appAuth = await waitForAuthClient();
    const sdk = appAuth.firebaseSdk;
    const auth = appAuth.firebaseAuth;
    byId("mypage-plan-cancel")?.addEventListener("click", async () => { if (!confirm("次回更新を停止しますか？契約期間終了までは利用できます。")) return; try { await window.PlanPolicy.cancelPlan(); byId("mypage-plan-message").textContent = "次回更新を停止しました。"; renderPlanStatus(); } catch (error) { byId("mypage-plan-message").textContent = error.message || "解約手続きを完了できませんでした。"; } });
    window.addEventListener("plan-state-changed", () => { renderPlanStatus(); renderPlanUsage(); });

    window.addEventListener("app-authorized", () => { void showUser(auth.currentUser); });
    window.addEventListener("auth-state-changed", () => {
      if (window.AppAuth?.uid && !window.AppAuth.busy && !busy) void showUser(auth.currentUser);
    });

    byId("profile-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const button = event.currentTarget.querySelector('button[type="submit"]');
      const name = window.MypageModel.validateDisplayName(byId("display-name").value);
      if (!name) {
        setStatus("profile-status", "表示名は前後の空白を除いて1〜50文字で入力してください。", true);
        byId("display-name").focus();
        return;
      }
      setBusy(button, true);
      setStatus("profile-status", "プロフィールを更新しています…");
      try {
        await sdk.updateProfile(auth.currentUser, { displayName: name });
        byId("display-name").value = name;
        const phone = byId("phone-number").value.trim();
        if (phone && !/^[0-9+()\-\s]{7,20}$/.test(phone)) {
          setStatus("profile-status", "電話番号の形式を確認してください。", true);
          return;
        }
        try {
          if (phone) localStorage.setItem(phoneStorageKey(auth.currentUser.uid), phone);
          else localStorage.removeItem(phoneStorageKey(auth.currentUser.uid));
        } catch { /* storage may be unavailable */ }
        setProfileEditing(false);
        window.dispatchEvent(new Event("profile-updated"));
        setStatus("profile-status", "表示名を更新しました。");
      } catch (error) {
        setStatus("profile-status", safeAuthMessage(error), true);
      } finally { setBusy(button, false); }
    });
    byId("profile-edit-button").addEventListener("click", () => { window.location.href = "profile-edit.html"; });


    byId("password-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const form = event.currentTarget;
      const button = form.querySelector('button[type="submit"]');
      const currentPassword = byId("current-password").value;
      const newPassword = byId("new-password").value;
      if (newPassword.length < 8) {
        setStatus("password-status", "新しいパスワードは8文字以上にしてください。", true);
        byId("new-password").focus();
        return;
      }
      if (window.MypageModel.passwordMismatch(newPassword, byId("confirm-password").value)) {
        setStatus("password-status", "新しいパスワードと確認入力が一致しません。", true);
        byId("confirm-password").focus();
        return;
      }
      setBusy(button, true);
      setStatus("password-status", "パスワードを変更しています…");
      try {
        const credential = sdk.EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
        await sdk.reauthenticateWithCredential(auth.currentUser, credential);
        await sdk.updatePassword(auth.currentUser, newPassword);
        form.reset();
        setStatus("password-status", "パスワードを変更しました。");
      } catch (error) {
        setStatus("password-status", safeAuthMessage(error), true);
      } finally { setBusy(button, false); }
    });

    byId("delete-confirmation").addEventListener("input", (event) => {
      byId("delete-account").disabled = event.currentTarget.value !== "削除" || busy;
    });
    byId("account-delete-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy || byId("delete-confirmation").value !== "削除") return;
      const button = byId("delete-account");
      setBusy(button, true);
      byId("delete-confirmation").disabled = true;
      setStatus("delete-status", "本人確認を行っています…");
      try {
        const user = auth.currentUser;
        const providers = providersFor(user);
        if (providers.has("google.com")) {
          const provider = new sdk.GoogleAuthProvider();
          provider.setCustomParameters({ prompt: "select_account" });
          await sdk.reauthenticateWithPopup(user, provider);
        } else if (providers.has("password")) {
          const currentPassword = window.prompt("本人確認のため、現在のパスワードを入力してください。");
          if (currentPassword === null) throw Object.assign(new Error(), { code: "auth/popup-closed-by-user" });
          const credential = sdk.EmailAuthProvider.credential(user.email, currentPassword);
          await sdk.reauthenticateWithCredential(user, credential);
        } else {
          throw new Error("このログイン方法では再認証できません。サポートへお問い合わせください。");
        }
        setStatus("delete-status", "保存データとアカウントを削除しています…");
        const response = await window.AppAuth.fetch("/api/account", {
          method: "DELETE",
          forceRefresh: true,
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmation: "削除" })
        });
        if (!response.ok) throw new Error("アカウントを削除できませんでした。再認証してから再試行してください。");
        const result = await response.json().catch(() => ({}));
        if (result.deleted !== true) throw new Error("削除結果を確認できませんでした。時間をおいて再試行してください。");
        setStatus("delete-status", "アカウントを削除しました。ログイン画面へ移動します。");
        byId("display-name").value = "";
        byId("account-email").value = "";
        await window.AppAuth.logout();
      } catch (error) {
        setStatus("delete-status", error.message?.startsWith("このログイン方法")
          ? error.message : safeAuthMessage(error), true);
        byId("delete-confirmation").disabled = false;
        setBusy(button, false);
        button.disabled = byId("delete-confirmation").value !== "削除";
      }
    });

    sdk.onAuthStateChanged(auth, (user) => {
      if (user && window.AppAuth?.uid === user.uid && !window.AppAuth.busy && !busy) void showUser(user);
    });
    const authorized = await appAuth.ready;
    if (authorized && window.AppAuth?.uid && auth.currentUser) void showUser(auth.currentUser);
    else status.textContent = "ログイン状態を確認できません。ログイン画面から再度ログインしてください。";
  } catch {
    status.textContent = "マイページを読み込めませんでした。通信状態を確認して再読み込みしてください。";
  }
}

initialize();
