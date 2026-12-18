import "./auth-core.js";
import { $, api } from "./clinic-partner-shared.js";
import { temporaryPassword } from "./clinic-partner-password-policy.js";
import {
  finishClinicEmailLink,
} from "./clinic-partner-email-link.js";
const page = document.body.dataset.partnerPage,
  draftKey = "meylon-clinic-application-draft";
const emailLoginHref = location.href;
let emailLoginBusy = false;
let emailLoginFinished = false;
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
function syncWebsiteSelection(form) {
  if (!form?.elements.noWebsite || !form.elements.officialUrl) return;
  const noWebsite=form.elements.noWebsite.checked;
  form.elements.officialUrl.disabled=noWebsite;
  form.elements.officialUrl.required=!noWebsite;
}
const registrationForm=$("partner-register-form");
registrationForm?.elements.noWebsite?.addEventListener("change",()=>syncWebsiteSelection(registrationForm));
syncWebsiteSelection(registrationForm);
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
        for (const [k, v] of Object.entries(draft.application)) {
          const input=form.elements.namedItem(k);
          if(input) { if(k === "noWebsite")input.checked=v === true;else input.value=v; }
        }
      syncWebsiteSelection(form);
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
    url: location.origin + "/clinic-partner-register.html",
  });
  $("auth-status").textContent =
    "確認メールを送信しました。リンクを開いて確認を完了した後、この画面に戻り「メール確認後に続ける」を押してください。申請はその操作後に送信されます。";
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
      officialUrl: form.elements.noWebsite?.checked ? "" : form.elements.officialUrl.value,
      noWebsite: form.elements.noWebsite?.checked === true,
      phone: form.elements.phone.value,
      name: form.elements.name.value,
    },
  });
  sessionStorage.removeItem(draftKey);
  $("auth-controls").hidden = true;
  $("verification-panel").hidden = true;
  $("registration-success").hidden = false;
  $("registration-success").focus();
  $("login-email-status").textContent = "管理者の承認後、登録メールアドレスへログイン用URLを送信します。";
  return true;
}
async function completeEmailLogin() {
  if (emailLoginBusy || emailLoginFinished) return;
  const form = $("email-link-form"),
    button = form.querySelector("button");
  if (!form.reportValidity()) return;
  emailLoginBusy = true;
  button.disabled = true;
  $("email-link-error").textContent = "";
  // An account-change auth callback may reload this page before Firebase resolves.
  // Keep the action link in memory so that reload cannot consume it a second time.
  history.replaceState(null, "", "/clinic-partner-login.html");
  try {
    await finishClinicEmailLink({
      sdk: auth().firebaseSdk,
      auth: auth().firebaseAuth,
      email: form.elements.email.value,
      href: emailLoginHref,
      storage: localStorage,
    });
    emailLoginFinished = true;
    location.replace("clinic-partner-password.html?from=email");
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
      "メールアドレスとログイン用リンクを確認してください。";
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
          officialUrl: form.elements.noWebsite?.checked ? "" : form.elements.officialUrl.value,
      noWebsite: form.elements.noWebsite?.checked === true,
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
    const response=await fetch('/api/password-reset-email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:input.value.trim(),clinic:true}),redirect:'error'});
    if (!response.ok) throw Object.assign(Error(response.status===429?'再送は10分以上あけてください。':'再設定メールを送信できませんでした。時間をおいて再試行してください。'),{status:response.status});
    $("auth-status").textContent =
      "該当アカウントがある場合、再設定メールはSMTPサーバーに受理されました。受信箱を確認してください。";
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
      "メールアドレスの確認後、新しいパスワードを設定します。";
    $("email-link-form").elements.email.value = "";
  } else renderAccount();
} else
  $("auth-status").textContent =
    "認証機能に接続できません。ページを再読み込みしてください。";
