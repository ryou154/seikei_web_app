import "./auth-core.js";
import { $, api } from "./clinic-partner-shared.js";
import { temporaryPassword, validateNewPassword } from "./clinic-partner-password-policy.js";
import {
  sendClinicLoginLink,
  finishClinicEmailLink,
} from "./clinic-partner-email-link.js";
const page = document.body.dataset.partnerPage,
  draftKey = "meylon-clinic-application-draft";
const emailLoginHref = location.href;
let emailLoginBusy = false;
let emailLoginFinished = false;
let emailLinkVerified = false;
const error = (t) => ($("partner-auth-error").textContent = t);
const auth = () => window.AppAuth;
const messages = {
  "auth/email-already-in-use":
    "このメールアドレスは登録済みです。ログインしてからクリニックの利用を申請できます。",
  "auth/invalid-email": "メールアドレスを確認してください。",
  "auth/weak-password": "別の強いパスワードを設定してください。",
  "auth/invalid-credential":
    "メールアドレスまたはパスワードを確認してください。",
  "auth/too-many-requests":
    "試行回数が多いため、時間をおいて再試行してください。",
  "auth/network-request-failed": "通信を確認して再試行してください。",
  "auth/operation-not-allowed":
    "現在メールでのログインを利用できません。運営にお問い合わせください。",
  "auth/invalid-action-code":
    "ログイン用リンクが無効か、すでに使用されています。",
  "auth/expired-action-code":
    "ログイン用リンクの期限が切れています。新しいメールを受け取ってください。",
};
const showError = (e) =>
  error(
    e.code
      ? messages[e.code] ||
          "認証処理を完了できませんでした。時間をおいて再試行してください。"
      : e.message || "処理を完了できませんでした。",
  );
function clearPasswords() {
  for (const input of document.querySelectorAll(
    "input[autocomplete=new-password],input[autocomplete=current-password]",
  ))
    input.value = "";
}
function renderAccount() {
  const user = auth()?.currentUser;
  if (!user) return;
  $("current-account").hidden = false;
  $("current-account-email").textContent = user.email + " でログイン中";
  $("verification-panel").hidden = user.emailVerified;
  if (page === "register") {
    const form = $("partner-register-form");
    form.elements.email.value = user.email;
    form.elements.email.readOnly = true;
    $("register-submit").textContent =
      "このアカウントでクリニック利用を申請する";
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || "null");
      if (draft?.uid === user.uid)
        for (const [k, v] of Object.entries(draft.application))
          if (form.elements.namedItem(k)) form.elements.namedItem(k).value = v;
    } catch {}
  }
}
document.querySelectorAll("[data-password]").forEach((b) =>
  b.addEventListener("click", () => {
    const input = $(b.dataset.password),
      visible = input.type === "password";
    input.type = visible ? "text" : "password";
    b.textContent = visible ? "非表示" : "表示";
    b.setAttribute("aria-pressed", String(visible));
  }),
);
async function sendVerification() {
  if (!auth()?.currentUser) return;
  await auth().firebaseSdk.sendEmailVerification(auth().currentUser, {
    url: location.origin + "/clinic-partner-login.html",
  });
  $("auth-status").textContent =
    "確認メールを送信しました。メールのリンクを開いてから、この画面に戻ってください。";
}
async function applySaved() {
  const user = auth()?.currentUser;
  if (!user || !(await auth().refreshSession())) {
    renderAccount();
    return false;
  }
  const form = $("partner-register-form");
  if (!form) return true;
  if (!form.reportValidity()) return false;
  await api("/api/partner/apply", {
    method: "POST",
    body: {
      clinicName: form.elements.clinicName.value,
      addressArea: form.elements.addressArea.value,
      streetAddress: form.elements.streetAddress.value,
      buildingName: form.elements.buildingName.value,
      postalCode: form.elements.postalCode.value,
      officialUrl: form.elements.officialUrl.value,
      phone: form.elements.phone.value,
      name: form.elements.name.value,
    },
  });
  sessionStorage.removeItem(draftKey);
  $("auth-controls").hidden = true;
  $("verification-panel").hidden = true;
  $("registration-success").hidden = false;
  $("registration-success").focus();
  await sendLoginNotice();
  return true;
}
async function sendLoginNotice() {
  const status = $("login-email-status"),
    button = $("send-clinic-login-link");
  button.disabled = true;
  status.textContent = "ログイン用リンクをメールで送信しています…";
  try {
    await sendClinicLoginLink({
      sdk: auth().firebaseSdk,
      auth: auth().firebaseAuth,
      origin: location.origin,
      storage: localStorage,
    });
    const localOnly = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    status.textContent = localOnly
      ? "ログイン用リンクを送信しました。この確認用リンクは同じPCで開いてください。スマートフォンで試す場合は、本番サイトから申請してください。"
      : "登録したメールアドレスにログイン用リンクを送信しました。スマートフォンでも開けます。リンク先で登録メールアドレスを入力し、パスワードを設定してください。";
    button.textContent = "ログイン用メールをもう一度送る";
  } catch (e) {
    status.textContent =
      "申請は保存しましたが、ログインメールを送信できませんでした。" +
      (messages[e.code] || "時間をおいて再試行してください。");
    button.textContent = "ログインメールの送信を再試行";
  } finally {
    button.disabled = false;
  }
}
$("send-clinic-login-link")?.addEventListener(
  "click",
  () => void sendLoginNotice(),
);
async function completeEmailLogin() {
  if (emailLoginBusy || emailLoginFinished) return;
  const form = $("email-link-form"),
    button = form.querySelector("button");
  if (!form.reportValidity()) return;
  const passwordError = validateNewPassword(form.elements.password.value, form.elements.confirmation.value);
  if (passwordError) { $("email-link-error").textContent = passwordError; return; }
  emailLoginBusy = true;
  button.disabled = true;
  $("email-link-error").textContent = "";
  // An account-change auth callback may reload this page before Firebase resolves.
  // Keep the action link in memory so that reload cannot consume it a second time.
  history.replaceState(null, "", "/clinic-partner-login.html");
  try {
    if (!emailLinkVerified) await finishClinicEmailLink({
      sdk: auth().firebaseSdk,
      auth: auth().firebaseAuth,
      email: form.elements.email.value,
      href: emailLoginHref,
      storage: localStorage,
    });
    emailLinkVerified = true;
    const user = auth().currentUser;
    if (!user || user.email?.toLowerCase() !== form.elements.email.value.trim().toLowerCase()) throw Error("申請したメールアドレスを確認してください。");
    form.elements.email.readOnly = true;
    const password = form.elements.password.value;
    await auth().firebaseSdk.updatePassword(user, password);
    await auth().firebaseSdk.reauthenticateWithCredential(user,
      auth().firebaseSdk.EmailAuthProvider.credential(user.email, password));
    await user.getIdToken(true);
    if (!(await auth().refreshSession())) throw Error("ログインを確認できませんでした。再試行してください。");
    const session = await api("/api/partner/session");
    if (session.application?.passwordChangeRequired) await api("/api/partner/password/complete", { method: "POST" });
    form.reset();
    emailLoginFinished = true;
    location.replace("clinic-partner.html");
  } catch (e) {
    const current = auth().currentUser;
    if (
      ["auth/invalid-action-code", "auth/expired-action-code"].includes(
        e.code,
      ) &&
      current?.emailVerified &&
      current.uid === auth().uid &&
      current.email?.toLowerCase() ===
        form.elements.email.value.trim().toLowerCase()
    ) {
      emailLoginFinished = true;
      location.replace("clinic-partner-password.html?from=email");
      return;
    }
    $("email-link-error").textContent =
      messages[e.code] ||
      (emailLinkVerified ? "パスワードの設定を完了できませんでした。12文字以上のパスワードを確認して、もう一度お試しください。" : "メールアドレスとログイン用リンクを確認してください。");
  } finally {
    emailLoginBusy = false;
    button.disabled = emailLoginFinished;
  }
}
$("email-link-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  void completeEmailLogin();
});
$("partner-login-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  error("");
  const form = event.currentTarget,
    submit = form.querySelector("button[type=submit]");
  if (!form.reportValidity()) return;
  submit.disabled = true;
  try {
    await auth().firebaseSdk.signInWithEmailAndPassword(
      auth().firebaseAuth,
      form.elements.email.value.trim(),
      form.elements.password.value,
    );
    clearPasswords();
    if (await auth().refreshSession()) location.assign("clinic-partner.html");
    else renderAccount();
  } catch (e) {
    showError(e);
  } finally {
    submit.disabled = false;
  }
});
$("partner-register-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  error("");
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const submit = $("register-submit");
  submit.disabled = true;
  try {
    if (!auth().currentUser) {
      const provisional = temporaryPassword();
      await auth().firebaseSdk.createUserWithEmailAndPassword(
        auth().firebaseAuth,
        form.elements.email.value.trim(),
        provisional,
      );
    }
    const user = auth().currentUser;
    sessionStorage.setItem(
      draftKey,
      JSON.stringify({
        uid: user.uid,
        application: {
          clinicName: form.elements.clinicName.value,
          addressArea: form.elements.addressArea.value,
          streetAddress: form.elements.streetAddress.value,
          buildingName: form.elements.buildingName.value,
          postalCode: form.elements.postalCode.value,
          officialUrl: form.elements.officialUrl.value,
          phone: form.elements.phone.value,
          name: form.elements.name.value,
        },
      }),
    );
    renderAccount();
    if (!user.emailVerified) {
      await sendVerification();
      return;
    }
    await applySaved();
  } catch (e) {
    showError(e);
    renderAccount();
  } finally {
    submit.disabled = false;
  }
});
$("send-verification").addEventListener("click", async () => {
  try {
    await sendVerification();
  } catch (e) {
    showError(e);
  }
});
$("refresh-verification").addEventListener("click", async () => {
  try {
    if (await auth().refreshSession()) {
      renderAccount();
      if (page === "register") await applySaved();
      else location.assign("clinic-partner.html");
    } else renderAccount();
  } catch (e) {
    showError(e);
  }
});
$("switch-account").addEventListener("click", async () => {
  sessionStorage.removeItem(draftKey);
  await auth()?.logout();
});
$("forgot-password")?.addEventListener("click", async () => {
  error("");
  const input = $("partner-login-form").elements.email;
  if (!input.reportValidity()) return;
  try {
    await auth().firebaseSdk.sendPasswordResetEmail(
      auth().firebaseAuth,
      input.value.trim(),
      { url: location.origin + "/clinic-partner-login.html" },
    );
    $("auth-status").textContent =
      "該当アカウントがある場合、パスワード再設定メールが届きます。";
  } catch (e) {
    showError(e);
  }
});
if (window.AppAuth) {
  await window.AppAuth.ready;
  $("auth-controls").disabled = false;
  if (
    page === "login" &&
    auth().firebaseSdk.isSignInWithEmailLink(auth().firebaseAuth, location.href)
  ) {
    $("partner-login-form").hidden = true;
    $("email-link-panel").hidden = false;
    $("auth-status").textContent =
      "メールアドレスと新しいパスワードを入力してください。設定後にログインします。";
    $("email-link-form").elements.email.value = "";
  } else renderAccount();
} else
  $("auth-status").textContent =
    "認証機能に接続できません。ページを再読み込みしてください。";
