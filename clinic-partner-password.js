import "./auth-core.js";
import { $, api } from "./clinic-partner-shared.js";
import { validateNewPassword } from "./clinic-partner-password-policy.js";
let owner = null,
  version = 0,
  updated = false,
  busy = false;
const fromEmailLink =
  new URLSearchParams(location.search).get("from") === "email";
let proofRequired = true;
const current = (uid, v) =>
  owner === uid && window.AppAuth?.uid === uid && v === version;
async function confirmChange(uid, v) {
  if (proofRequired)
    await api("/api/partner/password/complete", { method: "POST" });
  if (current(uid, v)) location.replace("clinic-partner.html");
}
async function start() {
  const uid = window.AppAuth?.uid;
  if (!uid) return;
  if (owner === uid && !$("password-controls").disabled) return;
  owner = uid;
  const v = ++version;
  try {
    const result = await api("/api/partner/session");
    if (!current(uid, v)) return;
    proofRequired = result.application?.passwordChangeRequired === true;
    if (!result.application && !fromEmailLink) {
      location.replace("clinic-partner-register.html");
      return;
    }
    if (proofRequired) {
      try {
        await api("/api/partner/password/complete", { method: "POST" });
        if (!current(uid, v)) return;
        proofRequired = false;
      } catch (e) {
        if (!current(uid, v)) return;
        if (e.status !== 428) throw e;
      }
    }
    if (!proofRequired && result.application) {
      location.replace("clinic-partner.html");
      return;
    }
    $("auth-status").textContent = "";
    $("password-account").textContent = window.AppAuth.email;
    $("password-controls").disabled = false;
  } catch (e) {
    if (current(uid, v)) $("auth-status").textContent = e.message;
  }
}
$("clinic-password-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy || !owner) return;
  const form = event.currentTarget,
    uid = owner,
    v = version;
  $("password-error").textContent = "";
  if (!updated) {
    if (!form.reportValidity()) return;
    const error = validateNewPassword(
      form.elements.password.value,
      form.elements.confirmation.value,
    );
    if (error) {
      $("password-error").textContent = error;
      return;
    }
  }
  busy = true;
  $("password-submit").disabled = true;
  try {
    if (!updated) {
      const password = form.elements.password.value;
      await window.AppAuth.firebaseSdk.updatePassword(
        window.AppAuth.currentUser,
        password,
      );
      if (!current(uid, v)) return;
      updated = true;
      form.reset();
      form.elements.password.disabled = true;
      form.elements.confirmation.disabled = true;
      $("new-password-fields").hidden = true;
      $("password-submit").textContent = "変更を確認して続ける";
      const sdk = window.AppAuth.firebaseSdk;
      await sdk.reauthenticateWithCredential(
        window.AppAuth.currentUser,
        sdk.EmailAuthProvider.credential(
          window.AppAuth.currentUser.email,
          password,
        ),
      );
    }
    await window.AppAuth.currentUser.getIdToken(true);
    await confirmChange(uid, v);
  } catch (e) {
    if (current(uid, v))
      $("password-error").textContent =
        e.code === "auth/requires-recent-login"
          ? "ログインし直してから、再度変更してください。"
          : e.code === "auth/weak-password" ||
              e.code === "auth/password-does-not-meet-requirements"
            ? "パスワードが条件を満たしていません。別のパスワードを入力してください。"
            : updated
              ? "パスワードは変更されましたが、確認に失敗しました。ボタンを押して確認を再試行してください。"
              : "パスワードを変更できませんでした。通信を確認して再試行してください。";
  } finally {
    busy = false;
    $("password-submit").disabled = false;
  }
});
$("password-logout").addEventListener("click", () => window.AppAuth?.logout());
window.addEventListener("app-locked", () => {
  version++;
  owner = null;
  $("password-controls").disabled = true;
  $("clinic-password-form").reset();
});
window.addEventListener("app-authorized", () => void start());
if (window.AppAuth?.uid) void start();
