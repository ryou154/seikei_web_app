// Transport-neutral rejection notice. Configure a mail provider separately before sending.
function buildRejectionMail(record) {
  if (!record.email || !record.rejectionReasonLabel) throw Error('Rejection notice needs a recipient and reason');
  return {
    from: 'c3241@oic.jp',
    to: record.email,
    subject: '【MEYLON】クリニック利用申請の審査結果',
    text: [
      `${record.name || 'ご担当者'} 様`, '',
      `${record.clinicName}の利用申請について、確認の結果、今回は承認を見送らせていただきました。`, '',
      '【却下理由】', record.rejectionReasonLabel,
      ...(record.rejectionReasonOther ? ['', '【詳細】', record.rejectionReasonOther] : []), '',
      '申請内容をご確認のうえ、以下の新規登録画面から修正して再申請してください。',
      new URL('/clinic-partner-register.html', process.env.CLINIC_PARTNER_PUBLIC_ORIGIN || 'https://seikei-web-app-688786456161.asia-northeast1.run.app').href, '', 'MEYLON'
    ].join('\n')
  };
}
module.exports = { buildRejectionMail };
// This address is intentionally fixed: callers cannot choose an arbitrary sender.
const REJECTION_FROM = 'c3241@oic.jp';
function createRejectionMailSender({ env = process.env, createTransport = options => require('nodemailer').createTransport(options) } = {}) {
  const password = env.CLINIC_REJECTION_SMTP_PASSWORD;
  if (!password) return undefined;
  const user = env.CLINIC_REJECTION_SMTP_USER || REJECTION_FROM;
  const host = env.CLINIC_REJECTION_SMTP_HOST || 'smtp.gmail.com';
  const port = Number(env.CLINIC_REJECTION_SMTP_PORT || 587);
  if (user !== REJECTION_FROM || !/^[a-zA-Z0-9.-]+$/.test(host) || ![465, 587].includes(port)) throw Error('Invalid clinic rejection mail configuration');
  const transport = createTransport({
    host, port, secure: port === 465, requireTLS: true,
    auth: { user, pass: password },
    tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    logger: false, debug: false, disableFileAccess: true, disableUrlAccess: true,
  });
  const send = async ({ to, subject, text }) => {
    if (typeof to !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to) ||
        typeof subject !== 'string' || !subject.trim() || /[\r\n]/.test(subject) || subject.length > 200 ||
        typeof text !== 'string' || !text.trim() || text.length > 10000) throw Error('Invalid rejection notice');
    const result = await transport.sendMail({from: {name:'MEYLON',address:REJECTION_FROM}, to, subject, text});
    if (!Array.isArray(result.accepted) || !result.accepted.some(address=>String(address).toLowerCase() === to.toLowerCase())) throw Error('Rejection email recipient was not accepted');
  };
  send.verify = () => transport.verify();
  return send;
}
module.exports.REJECTION_FROM = REJECTION_FROM;
module.exports.createRejectionMailSender = createRejectionMailSender;
