const test=require('node:test'),assert=require('node:assert/strict');
const {createPasswordResetSender}=require('../password-reset-mail');
const env={CLINIC_INVITATION_SMTP_PASSWORD:'fixture',FIREBASE_PROJECT_ID:'project.test',CLINIC_PARTNER_PUBLIC_ORIGIN:'https://app.example'};
const action='https://project.test.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=private&apiKey=public&continueUrl=https%3A%2F%2Fapp.example%2Flogin.html';

test('reset mail uses the fixed account destination and reports SMTP acceptance',async()=>{
 let settings,mail;
 const send=createPasswordResetSender({env,auth:{generatePasswordResetLink:async(email,options)=>{assert.equal(email,'user@example.com');settings=options;return action.replace('https%3A%2F%2Fapp.example%2Flogin.html',encodeURIComponent(options.url));}},createTransport:()=>({sendMail:async message=>{mail=message;return {accepted:['user@example.com']};}})});
 assert.equal(await send('user@example.com',false),true);
 assert.equal(settings.url,'https://app.example/login.html');assert.equal(mail.to,'user@example.com');
 assert.match(mail.text,/firebaseapp\.com\/__\/auth\/action/);
 assert.equal(await send('user@example.com',true),true);assert.equal(settings.url,'https://app.example/clinic-partner-login.html');
});
test('unknown account and SMTP rejection are never reported as delivered',async()=>{
 const missing=createPasswordResetSender({env,auth:{generatePasswordResetLink:async()=>{throw Object.assign(Error('missing'),{code:'auth/user-not-found'});}},createTransport:()=>({sendMail:async()=>{throw Error('must not send');}})});
 assert.equal(await missing('absent@example.com'),false);
 const rejected=createPasswordResetSender({env,auth:{generatePasswordResetLink:async()=>action},createTransport:()=>({sendMail:async()=>({accepted:[]})})});
 await assert.rejects(rejected('user@example.com'),/not accepted/);
 await assert.rejects(rejected('invalid'),{status:400});
});
