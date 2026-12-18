const { getAuth } = require('firebase-admin/auth');
const { getApps, initializeApp, applicationDefault } = require('firebase-admin/app');
const firebaseConfig = require('./firebase-config');

const DEFAULT_ORIGIN = 'https://seikei-web-app-688786456161.asia-northeast1.run.app';
function directClinicLoginLink(link, origin, projectId) {
  const source = new URL(link);
  if (![origin.origin, `https://${projectId}.firebaseapp.com`].includes(source.origin) || !['/__/auth/action','/verify-email.html'].includes(source.pathname)) throw Error('Invalid invitation action origin');
  const params = source.searchParams;
  if (params.get('mode') !== 'signIn' || !params.get('oobCode') || !params.get('apiKey') || params.get('continueUrl') !== new URL('/clinic-partner-login.html',origin.origin).href) throw Error('Invalid invitation action');
  const direct = new URL('/clinic-partner-login.html',origin.origin);
  for (const key of ['mode','oobCode','apiKey','lang','tenantId']) if (params.has(key)) direct.searchParams.set(key,params.get(key));
  return direct.href;
}
function createClinicInvitationSender({env = process.env, auth, createTransport = options => require('nodemailer').createTransport(options)} = {}) {
  const origin = new URL(env.CLINIC_PARTNER_PUBLIC_ORIGIN || DEFAULT_ORIGIN);
  if (origin.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) throw Error('Invalid clinic invitation origin');
  const password = env.CLINIC_INVITATION_SMTP_PASSWORD;
  if (!password) return undefined;
  if (!auth) {
    if (!getApps().length) initializeApp({credential:applicationDefault(),projectId:env.FIREBASE_PROJECT_ID || firebaseConfig.projectId});
    auth = getAuth();
  }
  const user = env.CLINIC_INVITATION_SMTP_USER || 'meylon2026@gmail.com';
  const host = env.CLINIC_INVITATION_SMTP_HOST || 'smtp.gmail.com';
  const port = Number(env.CLINIC_INVITATION_SMTP_PORT || 587);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user) || !/^[a-zA-Z0-9.-]+$/.test(host) || ![465, 587].includes(port)) throw Error('Invalid clinic invitation SMTP configuration');
  const transport = createTransport({host, port, secure:port === 465, requireTLS:true,
    auth:{user,pass:password}, tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},
    connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000,
    logger:false,debug:false,disableFileAccess:true,disableUrlAccess:true});
  return async email => {
    if (typeof email !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) throw Error('Invalid invitation email');
    let link;
    try {
      link = await auth.generateSignInWithEmailLink(email, {url:new URL('/clinic-partner-login.html',origin.origin).href,handleCodeInApp:true});
    } catch (error) {
      throw Object.assign(Error('Invitation link generation failed'), {stage:'LINK_GENERATION', code:String(error.code || 'UNKNOWN').replace(/[^A-Z0-9_/-]/gi,'').slice(0,60)});
    }
    const directLink = directClinicLoginLink(link, origin, env.FIREBASE_PROJECT_ID || firebaseConfig.projectId);
    let result;
    try {
      result = await transport.sendMail({from:{name:'MEYLON',address:user},to:email,
      subject:'【MEYLON】クリニック管理画面へのログイン案内',
      text:`クリニック管理画面へのログインはこちらから行ってください。\n\n${directLink}\n\n案内リンクは一度だけ使用できます。Gmailアプリで開けない場合は、最新の案内メールのリンクをSafariで開き、登録したメールアドレスを入力してください。\nこのメールに心当たりがない場合は、リンクを開かないでください。\nMEYLON`});
    } catch (error) {
      const code = String(error.code || 'UNKNOWN').replace(/[^A-Z0-9_/-]/gi,'').slice(0,60);
      const stage = code === 'EAUTH' ? 'SMTP_AUTH' : ['ETIMEDOUT','ECONNECTION','ESOCKET'].includes(code) ? 'SMTP_CONNECTION' : 'SMTP_SEND';
      throw Object.assign(Error('Invitation SMTP failed'), {stage,code});
    }
    if (!Array.isArray(result.accepted) || !result.accepted.some(address=>String(address).toLowerCase()===email.toLowerCase())) throw Object.assign(Error('Invitation recipient was not accepted by SMTP'),{stage:'RECIPIENT_ACCEPTANCE',code:'NOT_ACCEPTED'});
  };
}
module.exports = {createClinicInvitationSender,directClinicLoginLink};
