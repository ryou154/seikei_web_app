const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { createClinicInvitationSender } = require('../clinic-partner-invitation');
const { getAuth } = require('firebase-admin/auth');

function fail(stage) {
  console.error(`CONFIG_PROBE_FAILED stage=${stage}`);
  process.exit(1);
}
if (!process.env.CLINIC_INVITATION_SMTP_PASSWORD) fail('SECRET_MISSING');
try { initializeApp({credential:applicationDefault()}); } catch { fail('FIREBASE_INITIALIZATION'); }
try {
  if (!createClinicInvitationSender()) fail('SENDER_NOT_CONFIGURED');
} catch { fail('SENDER_CONFIGURATION'); }
console.log('CONFIG_PROBE_OK');
const recipient = process.env.CLINIC_INVITATION_TEST_RECIPIENT;
if (!recipient) fail('RECIPIENT_MISSING');
getAuth().generateSignInWithEmailLink(recipient, {
  url:'https://seikei-web-app-688786456161.asia-northeast1.run.app/clinic-partner-login.html',
  handleCodeInApp:true,
}).then(() => console.log('LINK_GENERATION_OK')).catch(error => {
  const allowed = new Set(['auth/operation-not-allowed','auth/unauthorized-continue-uri','auth/invalid-continue-uri','auth/insufficient-permission','auth/internal-error','auth/invalid-email','auth/project-not-found']);
  console.error(`LINK_GENERATION_FAILED code=${allowed.has(error.code) ? error.code : 'OTHER'}`);
  process.exitCode = 1;
});
