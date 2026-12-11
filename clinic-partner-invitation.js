const firebaseConfig = require('./firebase-config');
function createClinicInvitationSender({ request = fetch, origin = process.env.CLINIC_PARTNER_PUBLIC_ORIGIN || 'https://seikei-web-app-688786456161.asia-northeast1.run.app', apiKey = firebaseConfig.apiKey } = {}) {
  const base = new URL(origin);
  if (base.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw Error('Invalid clinic invitation origin');
  const continueUrl = new URL('/clinic-partner-login.html', base.origin).href;
  return async email => {
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Invalid invitation email');
    const response = await request('https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=' + encodeURIComponent(apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Firebase-Locale': 'ja' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ requestType: 'EMAIL_SIGNIN', email, continueUrl, canHandleCodeInApp: true })
    });
    if (!response.ok) throw Error('Clinic invitation delivery request failed');
    // Never persist or log Firebase action codes or email links.
  };
}
module.exports = { createClinicInvitationSender };
