const {initializeApp,getApps,applicationDefault}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {createHash}=require('node:crypto');
const config=require('./firebase-config');
function auth() {
  const name='clinic-applicant';
  const app=getApps().find(a=>a.name===name) || initializeApp({credential:applicationDefault(),projectId:config.projectId},name);
  return getAuth(app);
}
async function lookup(email) {
  try { return await auth().getUserByEmail(email); }
  catch(error) { if(error.code==='auth/user-not-found') return null; throw error; }
}
async function resolveApplicant(email) {
  const user=await lookup(email);
  return {uid:user?.uid || 'app_'+createHash('sha256').update(email).digest('hex').slice(0,40),email};
}
async function ensureApplicationAccount(application) {
  const user=await lookup(application.email);
  if(user) {
    if(user.uid!==application.uid) throw Error('メールアドレスの登録状態が変更されています。申請内容を確認してください。');
    return;
  }
  try { await auth().createUser({uid:application.uid,email:application.email,emailVerified:false}); }
  catch(error) {
    const existing=await lookup(application.email);
    if(existing?.uid!==application.uid) throw error;
  }
}
module.exports={resolveApplicant,ensureApplicationAccount};
