function loginUrl(value) {
  try {
    const url = new URL(value);
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/clinic-partner-login.html"
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
function createPartnerMailer(
  env = process.env,
  factory = (options) => require("nodemailer").createTransport(options),
) {
  const url = loginUrl(env.CLINIC_PARTNER_LOGIN_URL);
  const from = env.CLINIC_PARTNER_MAIL_FROM || "";
  const port = Number(env.CLINIC_PARTNER_SMTP_PORT || 587);
  const configured =
    env.CLINIC_PARTNER_MAIL_ENABLED === "true" &&
    Boolean(
      url &&
      from &&
      !/[\r\n]/.test(from) &&
      env.CLINIC_PARTNER_SMTP_HOST &&
      env.CLINIC_PARTNER_SMTP_USER &&
      env.CLINIC_PARTNER_SMTP_PASSWORD &&
      [465, 587].includes(port),
    );
  let transport;
  return {
    configured,
    async send({ email, clinicName }) {
      if (!configured) throw Error("Mail is not configured");
      if (
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      )
        throw Error("Invalid recipient");
      transport ||= factory({
        host: env.CLINIC_PARTNER_SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: true,
        auth: {
          user: env.CLINIC_PARTNER_SMTP_USER,
          pass: env.CLINIC_PARTNER_SMTP_PASSWORD,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 20000,
      });
      const result = await transport.sendMail({
        from,
        to: email,
        subject: "【MEYLON】クリニック利用申請受付・ログインのご案内",
        text: `${clinicName}\nご担当者様\n\nクリニックの利用申請を受け付けました。\n以下のログイン画面から、登録したメールアドレスとパスワードでログインしてください。\n\n${url}\n\n管理者の所属承認後にクリニックの管理機能をご利用いただけます。\nこのメールにパスワードは記載していません。\nお心当たりがない場合は、このメールを破棄してください。`,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      if (!result.accepted?.length || result.rejected?.length)
        throw Error("Mail was not accepted");
    },
  };
}
module.exports = { createPartnerMailer, loginUrl };
