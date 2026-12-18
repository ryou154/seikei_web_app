const {getAuth} = require('firebase-admin/auth');
const {getApps,initializeApp,applicationDefault} = require('firebase-admin/app');
const firebaseConfig = require('./firebase-config');

function createPasswordResetSender({env=process.env,auth,createTransport=options=>require('nodemailer').createTransport(options)}={}) {
  const password=env.CLINIC_INVITATION_SMTP_PASSWORD;
  if (!password) return undefined;
  const projectId=env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
  const origin=new URL(env.CLINIC_PARTNER_PUBLIC_ORIGIN || 'https://seikei-web-app-688786456161.asia-northeast1.run.app');
  if (origin.protocol!=='https:') throw Error('Invalid reset origin');
  if (!auth) {
    if (!getApps().length) initializeApp({credential:applicationDefault(),projectId});
    auth=getAuth();
  }
  const user=env.CLINIC_INVITATION_SMTP_USER || 'meylon2026@gmail.com';
  const host=env.CLINIC_INVITATION_SMTP_HOST || 'smtp.gmail.com';
  const port=Number(env.CLINIC_INVITATION_SMTP_PORT || 587);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user) || !/^[a-zA-Z0-9.-]+$/.test(host) || ![465,587].includes(port)) throw Error('Invalid reset SMTP configuration');
  const transport=createTransport({host,port,secure:port===465,requireTLS:true,auth:{user,pass:password},tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000,logger:false,debug:false,disableFileAccess:true,disableUrlAccess:true});
  return async (email,clinic=false)=>{
    if (typeof email!=='string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) throw Object.assign(Error('Invalid email'),{status:400});
    const continuation=new URL(clinic?'/clinic-partner-login.html':'/login.html',origin.origin).href;
    let link;
    try { link=await auth.generatePasswordResetLink(email,{url:continuation}); }
    catch(error) { if (error.code==='auth/user-not-found') return false; throw Error('Reset link generation failed'); }
    const source=new URL(link);
    if (![origin.origin,`https://${projectId}.firebaseapp.com`].includes(source.origin) || !['/verify-email.html','/__/auth/action'].includes(source.pathname) || source.searchParams.get('mode')!=='resetPassword' || !source.searchParams.get('oobCode') || !source.searchParams.get('apiKey') || source.searchParams.get('continueUrl')!==continuation) throw Error('Invalid reset action');
    const action=new URL(`https://${projectId}.firebaseapp.com/__/auth/action`);
    for(const key of ['mode','oobCode','apiKey','continueUrl','lang','tenantId']) if(source.searchParams.has(key)) action.searchParams.set(key,source.searchParams.get(key));
    const result=await transport.sendMail({from:{name:'MEYLON',address:user},to:email,subject:'【MEYLON】パスワード再設定',text:`パスワードを再設定するには、以下のリンクを開いてください。\n\n${action.href}\n\nこのメールに心当たりがない場合は、リンクを開かないでください。\nMEYLON`});
    if (!Array.isArray(result.accepted) || !result.accepted.some(address=>String(address).toLowerCase()===email.toLowerCase())) throw Error('Reset recipient was not accepted by SMTP');
    return true;
  };
}
module.exports={createPasswordResetSender};
