import { avatarSource, changeAvatar } from "./profile-avatar.js";

const byId = id => document.getElementById(id);
const phoneKey = uid => "meylon-profile-phone:" + uid;
const input = byId("profile-icon-input");
const remove = byId("profile-icon-remove");
const form = byId("profile-edit-form");
const submit = form.querySelector('button[type="submit"]');
let currentUser;

function status(message, error = false) {
  const el = byId("profile-edit-status");
  el.textContent = message;
  el.dataset.error = String(error);
}

function renderIcon() {
  const auth = window.AppAuth;
  if (!auth?.uid || auth.uid !== currentUser?.uid) return;
  const box = byId("profile-icon-preview");
  const src = avatarSource(auth);
  box.textContent = (currentUser.displayName?.[0] || "M").toUpperCase();
  if (src) {
    const img = new Image();
    img.src = src;
    img.alt = "プロフィールアイコン";
    box.replaceChildren(img);
  }
}

function loadUser() {
  const auth = window.AppAuth;
  if (!auth?.uid || auth.currentUser?.uid !== auth.uid) return;
  currentUser = auth.currentUser;
  byId("display-name").value = currentUser.displayName || "";
  byId("account-email").value = currentUser.email || "";
  byId("account-id").value = currentUser.uid;
  try { byId("phone-number").value = localStorage.getItem(phoneKey(currentUser.uid)) || ""; }
  catch { byId("phone-number").value = ""; }
  renderIcon();
  byId("app-content").hidden = false;
}

window.addEventListener("app-authorized", loadUser);
window.addEventListener("auth-state-changed", loadUser);
window.addEventListener("profile-updated", renderIcon);
loadUser();

async function saveIcon(file) {
  if (input.disabled || !currentUser) return;
  if (file && (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024)) {
    status("PNG・JPEG・WebPの2MB以内の画像を選択してください。", true);
    return;
  }
  const uid = currentUser.uid;
  input.disabled = remove.disabled = submit.disabled = true;
  status("プロフィール画像を更新しています…");
  try {
    await changeAvatar(uid, file);
    if (window.AppAuth.uid === uid) status(file ? "プロフィール画像を更新しました。" : "プロフィール画像を削除しました。");
  } catch {
    if (window.AppAuth.uid === uid) status("プロフィール画像を更新できませんでした。画像や通信状態を確認して再試行してください。", true);
  } finally {
    input.disabled = remove.disabled = submit.disabled = false;
  }
}

input.addEventListener("change", async () => {
  const file = input.files[0];
  if (file) await saveIcon(file);
  input.value = "";
});
remove.addEventListener("click", () => saveIcon(null));

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (submit.disabled || !currentUser || currentUser.uid !== window.AppAuth.uid) return;
  const name = byId("display-name").value.trim();
  const phone = byId("phone-number").value.trim();
  if (!name || name.length > 50) return status("表示名を1〜50文字で入力してください。", true);
  if (phone && !/^[0-9+()\-\s]{7,20}$/.test(phone)) return status("電話番号の形式を確認してください。", true);
  try {
    await window.AppAuth.firebaseSdk.updateProfile(currentUser, { displayName: name });
    if (phone) localStorage.setItem(phoneKey(currentUser.uid), phone);
    else localStorage.removeItem(phoneKey(currentUser.uid));
    window.location.assign("mypage.html");
  } catch { status("保存できませんでした。もう一度お試しください。", true); }
});
