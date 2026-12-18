// Firebase uses the same action URL for all email templates. Never use an
// arbitrary continueUrl as the destination or take Firebase config from the link.
const message = document.getElementById("verification-status");
const next = document.getElementById("verification-next");
const query = new URLSearchParams(location.search);
const fragment = new URLSearchParams(location.hash.slice(1));
// Mail readers can append tracking parameters before an SMTP link's fragment.
const params = !query.has("mode") && fragment.has("mode") ? fragment : query;
history.replaceState(null, "", location.pathname);

function show(text, href = "/login.html", label = "ログイン画面へ") {
  message.textContent = text;
  next.href = href;
  next.textContent = label;
  next.hidden = false;
}

async function handleEmailAction() {
  const mode = params.get("mode");
  const code = params.get("oobCode");
  const continued = !mode && !code && params.get("confirmed") === "1";
  if (!continued && (!code || !mode)) {
    show("確認用URLが不完全です。最新のメールのリンクを開き直してください。");
    return;
  }

  await import("./auth-core.js");
  const app = window.AppAuth;
  await app.ready;
  const auth = app.firebaseAuth;
  const sdk = app.firebaseSdk;
  const clinic = params.get("continueUrl") === location.origin + "/clinic-partner-register.html";
  if (!continued && (mode !== "verifyEmail" || clinic)) {
    const target = new URL(`https://${auth.app.options.projectId}.firebaseapp.com/__/auth/action`);
    target.searchParams.set("apiKey", auth.app.options.apiKey);
    for (const key of ["mode", "oobCode", "lang", "tenantId"]) {
      if (params.has(key)) target.searchParams.set(key, params.get(key));
    }
    const back = params.get("continueUrl");
    if (clinic || back === location.origin + "/clinic-partner-login.html") target.searchParams.set("continueUrl", back);
    location.replace(target.href);
    return;
  }

  const user = app.currentUser;
  if (!continued) {
    const info = await sdk.checkActionCode(auth, code);
    if (info.operation !== "VERIFY_EMAIL" || !info.data.email) {
      show("メールアドレス確認用のリンクを開いてください。");
      return;
    }
    if (app.currentUser !== user || (user && user.email?.toLowerCase() !== info.data.email.toLowerCase())) {
      show("別のアカウントが開いています。登録したブラウザで確認メールのリンクを開き直してください。");
      return;
    }
    await sdk.applyActionCode(auth, code);
  }

  if (!user) {
    show("登録したタブに戻ると自動でログインします。このブラウザでは、まもなくログイン画面に移動します。");
    setTimeout(() => { if (!app.currentUser) location.replace("/login.html"); }, 2500);
    return;
  }

  // Neither a return URL nor a valid email code is a sign-in credential.
  if (app.currentUser !== user || !await app.refreshSession() || app.uid !== user.uid) {
    show("ログインを確認できませんでした。登録したタブに戻るか、ログイン画面から再度お試しください。");
    return;
  }
  show("メールアドレスを確認しました。ログインが完了したので、まもなくホームへ移動します。", "/home.html", "今すぐホームへ");
  setTimeout(() => {
    if (app.currentUser === user && app.uid === user.uid) location.replace("/home.html");
    else show("ログイン状態が変わりました。登録したアカウントでログインしてください。");
  }, 2500);
}

try {
  await handleEmailAction();
} catch (error) {
  if (["auth/invalid-action-code", "auth/expired-action-code"].includes(error?.code)) {
    show("このリンクは使用済みか、有効期限が切れています。登録したタブに戻り、未確認の場合は確認メールを再送してください。");
  } else {
    show("確認を完了できませんでした。通信環境を確認し、登録画面に戻ってもう一度お試しください。");
  }
}
