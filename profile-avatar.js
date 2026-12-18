// One state per signed-in account, shared by navigation and the profile pages.
const key = uid => `meylon-profile-icon:${uid}`;
let state;

function cached(uid) {
  try {
    const value = localStorage.getItem(key(uid));
    if (/^data:image\/(png|jpeg|webp);base64,/.test(value)) return value;
  } catch { /* Storage may be disabled. */ }
  return null;
}

export function avatarSource(auth) {
  if (!auth?.uid) return "";
  const saved = state?.uid === auth.uid ? state.avatar : cached(auth.uid);
  return saved || auth.photoURL || auth.currentUser?.photoURL || "";
}

async function thumbnail(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const size = Math.min(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d").drawImage(image,
    (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2, size, size,
    0, 0, 256, 256);
  return canvas.toDataURL("image/png");
}

function active(request) {
  return state === request && window.AppAuth?.uid === request.uid;
}

async function send(request, method, avatar, migrate = false) {
  if (!active(request)) throw new Error("アカウントが変更されました。");
  const response = await window.AppAuth.fetch("/api/account/avatar", {
    method, cache: "no-store",
    ...(method === "PUT" && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatar, migrate })
    })
  });
  if (!response.ok) throw new Error("プロフィール画像を同期できませんでした。");
  const data = await response.json();
  if (typeof data.initialized !== "boolean" ||
      !(data.avatar === null || (typeof data.avatar === "string" && data.avatar.startsWith("data:image/png;base64,")))) {
    throw new Error("プロフィール画像の応答が不正です。");
  }
  return data;
}

function apply(request, avatar) {
  if (!active(request)) return;
  request.avatar = avatar;
  try {
    if (avatar) localStorage.setItem(key(request.uid), avatar);
    else localStorage.removeItem(key(request.uid));
  } catch { /* The server copy works even if the local cache is full. */ }
  window.dispatchEvent(new Event("profile-updated"));
}

export function clearAvatarState() {
  state = undefined;
}

export async function refreshAvatar() {
  const uid = window.AppAuth?.uid;
  if (!uid || (state?.uid === uid && state.busy)) return;
  const request = { uid, avatar: state?.uid === uid ? state.avatar : cached(uid), busy: true };
  state = request;
  try {
    let result = await send(request, "GET");
    if (!result.initialized && request.avatar && active(request)) {
      // Migrate only if no device has saved or removed an icon yet.
      result = await send(request, "PUT", await thumbnail(request.avatar), true);
    }
    apply(request, result.avatar);
  } finally {
    request.busy = false;
  }
}

export async function changeAvatar(uid, file) {
  if (!uid || window.AppAuth?.uid !== uid) throw new Error("ログインしてください。");
  // A pending read must not overwrite an explicit selection.
  const request = { uid, avatar: state?.uid === uid ? state.avatar : cached(uid), busy: true };
  state = request;
  const src = file ? URL.createObjectURL(file) : null;
  try {
    const result = src
      ? await send(request, "PUT", await thumbnail(src))
      : await send(request, "DELETE");
    apply(request, result.avatar);
  } finally {
    if (src) URL.revokeObjectURL(src);
    request.busy = false;
  }
}
