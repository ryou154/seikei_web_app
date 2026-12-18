// One-off Cloud Run Job entry point. Never print the link or credentials.
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { createClinicInvitationSender } = require('../clinic-partner-invitation');

async function main() {
  const recipient = process.env.CLINIC_INVITATION_TEST_RECIPIENT;
  if (!recipient) throw Error('Test recipient is missing');
  initializeApp({credential:applicationDefault()});
  const send = createClinicInvitationSender();
  if (!send) throw Error('Invitation SMTP is not configured');
  await send(recipient);
  console.log('SMTP_ACCEPTED');
}
main().catch(error => {
  const stages = new Set(['LINK_GENERATION','SMTP_AUTH','SMTP_CONNECTION','SMTP_SEND','RECIPIENT_ACCEPTANCE']);
  const codes = new Set(['EAUTH','ETIMEDOUT','ECONNECTION','ESOCKET','ECONNREFUSED','ENOTFOUND','NOT_ACCEPTED']);
  const stage = stages.has(error.stage) ? error.stage : 'CONFIGURATION_OR_SECRET';
  const code = codes.has(error.code) ? error.code : 'UNKNOWN';
  console.error(`SMTP_TEST_FAILED stage=${stage} code=${code}`);
  process.exitCode = 1;
});
