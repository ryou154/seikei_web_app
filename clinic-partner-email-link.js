const emailKey = "meylon-clinic-login-email";
export function storedClinicEmail(storage) {
  try {
    return storage.getItem(emailKey) || "";
  } catch {
    return "";
  }
}
export async function sendClinicLoginLink({ sdk, auth, origin, storage }) {
  const email = auth.currentUser?.email;
  if (!auth.currentUser?.emailVerified || !email)
    throw Error("メール確認済みのアカウントで申請してください。");
  await sdk.sendSignInLinkToEmail(auth, email, {
    url: new URL("/clinic-partner-login.html", origin).href,
    handleCodeInApp: true,
  });
  try {
    storage.setItem(emailKey, email);
  } catch {}
}
export async function finishClinicEmailLink({
  sdk,
  auth,
  email,
  href,
  storage,
}) {
  if (!sdk.isSignInWithEmailLink(auth, href))
    throw Error("ログイン用リンクが無効です。");
  const result = await sdk.signInWithEmailLink(auth, email.trim(), href);
  try {
    storage.removeItem(emailKey);
  } catch {}
  return result;
}
