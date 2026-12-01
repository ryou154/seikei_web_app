export function temporaryPassword(cryptoApi = crypto) {
  const bytes = cryptoApi.getRandomValues(new Uint8Array(24));
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  return (
    Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("") + "aA1!"
  );
}
export function validateNewPassword(password, confirmation) {
  if (password.length < 12 || password.length > 128)
    return "新しいパスワードは12〜128文字で設定してください。";
  if (password !== confirmation) return "確認用パスワードが一致していません。";
  return "";
}
