const test=require('node:test'),assert=require('node:assert/strict');
const {buildRejectionMail,createRejectionMailSender,REJECTION_FROM}=require('../clinic-partner-rejection-mail');
const {createPartnerService}=require('../clinic-partner-service');
const {database}=require('./helpers/clinic-partner-memory');
const identity={uid:'staff',email:'staff@example.invalid'},admin={uid:'admin',email:'admin@example.invalid'};
async function fixture(sender){const db=database(),service=createPartnerService(db,{sendRejectionNotice:sender});await service.apply(identity,{clinicName:'Clinic',name:'Staff',phone:'000',officialUrl:'https://clinic.example.invalid'});return {db,service,reject:()=>service.review(admin,identity.uid,{status:'rejected',confirmed:true,rejectionReason:'other',rejectionReasonOther:'詳細な却下理由'})};}
test('missing SMTP password disables email without creating a transport',()=>{assert.equal(createRejectionMailSender({env:{},createTransport(){throw Error('must not run');}}),undefined);});
test('SMTP sender uses c3241 with authenticated TLS and no arbitrary sender override',async()=>{
 let options,mail,verified=0;const sender=createRejectionMailSender({env:{CLINIC_REJECTION_SMTP_PASSWORD:'test-only-credential'},createTransport:value=>{options=value;return {verify:async()=>verified++,sendMail:async value=>{mail=value;return {accepted:[value.to]};}};}});
 await sender({to:identity.email,subject:'審査結果',text:'却下理由',from:'attacker@example.invalid'});assert.equal(mail.from.address,'c3241@oic.jp');assert.equal(options.auth.user,REJECTION_FROM);assert.equal(options.requireTLS,true);assert.equal(options.tls.rejectUnauthorized,true);assert.equal(options.port,587);assert.equal(options.secure,false);assert.equal(options.disableUrlAccess,true);await sender.verify();assert.equal(verified,1);
});
test('SMTP rejects unsupported configuration and invalid recipients before sending',async()=>{
 assert.throws(()=>createRejectionMailSender({env:{CLINIC_REJECTION_SMTP_PASSWORD:'test',CLINIC_REJECTION_SMTP_USER:'other@example.invalid'}}),/configuration/);
 assert.throws(()=>createRejectionMailSender({env:{CLINIC_REJECTION_SMTP_PASSWORD:'test',CLINIC_REJECTION_SMTP_PORT:'25'}}),/configuration/);
 let calls=0;const sender=createRejectionMailSender({env:{CLINIC_REJECTION_SMTP_PASSWORD:'test'},createTransport:()=>({sendMail:async()=>{calls++;return {accepted:[]};}})});
 await assert.rejects(sender({to:'one@example.invalid,two@example.invalid',subject:'Result',text:'Reason'}),/Invalid/);
 await assert.rejects(sender({to:identity.email,subject:'Result\r\nBcc:other@example.invalid',text:'Reason'}),/Invalid/);assert.equal(calls,0);
 await assert.rejects(sender({to:identity.email,subject:'Result',text:'Reason'}),/not accepted/);
});
test('without sending configuration, rejection saves the immutable email as not sent',async()=>{
 const f=await fixture();const result=await f.reject();assert.equal(result.application.status,'rejected');assert.equal(result.rejectionEmail.status,'not_configured');let [record]=await f.service.rejectedApplications();const mail=record.emailNotification;assert.equal(mail.from,REJECTION_FROM);assert.equal(mail.to,identity.email);assert.match(mail.text,/その他/);assert.match(mail.text,/詳細な却下理由/);assert.equal(mail.status,'not_configured');
 const notices=[];const restarted=createPartnerService(f.db,{sendRejectionNotice:async notice=>notices.push(notice)});assert.equal((await restarted.sendRejectionMail(admin,record.id)).status,'sent');assert.equal(notices[0].text,mail.text);await restarted.sendRejectionMail(admin,record.id);assert.equal(notices.length,1);
});
test('transport failure preserves rejection and retry sends only after successful commit',async()=>{
 const f=await fixture(async()=>{assert.equal(f.db.values.get('clinicPartnerMembers/staff').status,'rejected');throw Error('provider-secret');});const result=await f.reject();assert.equal(result.rejectionEmail.status,'failed');const [record]=await f.service.rejectedApplications();assert.equal(record.emailNotification.status,'failed');assert.ok(!JSON.stringify(record).includes('provider-secret'));
});
test('concurrent rejection notice attempts share the delivery claim',async()=>{
 let finish;const f=await fixture(async()=>new Promise(resolve=>finish=resolve));const rejection=f.reject();while(!finish)await new Promise(setImmediate);const [record]=await f.service.rejectedApplications();assert.equal((await f.service.sendRejectionMail(admin,record.id)).status,'sending');finish();await rejection;assert.equal((await f.service.rejectedApplications())[0].emailNotification.status,'sent');
});
test('plain-text notification contains the selected reason and uses a fixed subject',()=>{const mail=buildRejectionMail({clinicName:'Clinic',name:'Staff',email:identity.email,rejectionReasonLabel:'申請内容に相違がある'});assert.equal(mail.from,REJECTION_FROM);assert.match(mail.text,/申請内容に相違がある/);assert.equal(mail.subject,'【MEYLON】クリニック利用申請の審査結果');});
