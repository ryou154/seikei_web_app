const { createHash } = require("node:crypto");
const { verificationRecipient, generateVerificationLink } = require("./auth-server");

// Only a trusted, server-configured origin may receive the one-time code.
function verificationMessage(origin, firebaseLink) {
  const params = new URL(firebaseLink).searchParams;
  const code = params.get("oobCode");
  if (params.get("mode") !== "verifyEmail" || !code) throw new Error("Invalid verification link");
  // The fragment stays out of HTTP request logs.
  const link = origin + "/verify-email.html#mode=verifyEmail&oobCode=" + encodeURIComponent(code);
  const href = link.replaceAll("&", "&amp;");
  const intro = "MEYLONへのご登録ありがとうございます。登録に使用したブラウザでリンクを開いてください。";
  const footer = "このメールに心当たりがない場合は、リンクを開かずに削除してください。";
  return {
    subject: "【MEYLON】メールアドレスの確認",
    text: `${intro}\n\nメールアドレスを確認する\n${link}\n\n${footer}`,
    html: `<div lang="ja" style="max-width:520px;margin:auto;padding:20px;font:16px/1.7 sans-serif;color:#173d50">
      <p>${intro}</p>
      <p><a href="${href}" style="display:inline-block;background:#08677b;color:white;padding:14px 22px;border-radius:8px;text-decoration:none;font-weight:bold">メールアドレスを確認する</a></p>
      <p>ボタンが押せない場合は、次のURLをコピーして登録画面の「メールのリンクを押せない場合」に貼り付けてください。</p>
      <p style="word-break:break-all"><a href="${href}">${href}</a></p>
      <p>${footer}</p></div>`
  };
}

async function reserveSend(db, email) {
  const key = createHash("sha256").update(email.toLowerCase()).digest("hex");
  const ref = db.collection("verificationMailLimits").doc(key);
  return db.runTransaction(async tx => {
    const last = (await tx.get(ref)).data();
    const now = Date.now();
    const active = last && last.expiresAt.toMillis() > now;
    const count = active ? last.count : 0;
    if (count >= 5 || (active && now - last.sentAt < 60000)) return false;
    tx.set(ref, { count: count + 1, sentAt: now, expiresAt: active ? last.expiresAt : new Date(now + 86400000) });
    return true;
  });
}

function createVerificationMailer(db, env = process.env, {
  recipient = verificationRecipient, generate = generateVerificationLink,
  transport = options => require("nodemailer").createTransport(options)
} = {}) {
  if (!env.VERIFICATION_SMTP_HOST) return null;
  const port = Number(env.VERIFICATION_SMTP_PORT || 465);
  const origin = new URL(env.VERIFICATION_SITE_ORIGIN).origin;
  const from = env.VERIFICATION_FROM;
  const user = env.VERIFICATION_SMTP_USER;
  const pass = env.VERIFICATION_SMTP_PASSWORD;
  if (!origin.startsWith("https://") || ![465, 587].includes(port) || !from || !user || !pass) {
    throw new Error("Invalid verification mail configuration");
  }
  const mailer = transport({
    host: env.VERIFICATION_SMTP_HOST, port, secure: port === 465, requireTLS: true,
    auth: { user, pass }, disableFileAccess: true, disableUrlAccess: true,
    connectionTimeout: 10000, socketTimeout: 15000
  });
  return async function sendVerification(request) {
    const email = await recipient(request);
    if (!await reserveSend(db, email)) return 429;
    try {
      const message = verificationMessage(origin, await generate(email));
      await mailer.sendMail({ from: { name: "MEYLON", address: from }, to: { address: email }, ...message });
      return 200;
    } catch {
      // Do not expose a provider error containing a recipient or action link.
      return 503;
    }
  };
}

module.exports = { createVerificationMailer };
