const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {createPartnerService}=require('../clinic-partner-service');
const {createPartnerHandler}=require('../clinic-partner-api');
const {createClinicInvitationSender,directClinicLoginLink}=require('../clinic-partner-invitation');
const {database}=require('./helpers/clinic-partner-memory');
const admin={uid:'admin'},staff={uid:'new-staff',email:'staff@example.invalid'};

test('approved list includes sent and legacy applications without private import data',async()=>{
 const db=database();
 await db.collection('clinicPartnerMembers').doc('sent').set({status:'approved',clinicName:'Sent',email:'sent@example.invalid',loginInvitation:{status:'sent',sentAt:'2026-01-01',attempt:'private'},officialImport:{secret:'private'}});
 await db.collection('clinicPartnerMembers').doc('legacy').set({status:'approved',clinicName:'Legacy'});
 await db.collection('clinicPartnerMembers').doc('pending').set({status:'pending'});
 const list=await createPartnerService(db).approvedApplications();
 assert.deepEqual(list.map(a=>a.uid).sort(),['legacy','sent']);
 assert.equal(list.find(a=>a.uid==='sent').loginInvitation.status,'sent');
 assert.ok(!JSON.stringify(list).includes('private'));
});
async function fixture(sender) {
 const db=database();const calls=[];
 const service=createPartnerService(db,{sendLoginInvitation:async email=>{calls.push(email);assert.equal(db.values.get('clinicPartnerMembers/'+staff.uid).status,'approved');if(sender)await sender(email,db);}});
 db.values.set('clinics/clinic-a',{name:'Clinic A',publicationStatus:'published'});
 await service.apply(staff,{clinicName:'Test Clinic',name:'Test Staff',phone:'0000000000',officialUrl:'https://clinic.example',address:'Test address'});
 return {db,service,calls,approve:()=>service.review(admin,staff.uid,{confirmed:true,status:'approved',clinicId:'clinic-a'})};
}
test('application sends no invitation; only committed approval sends to stored applicant email',async()=>{
 const f=await fixture();assert.equal(f.calls.length,0);const result=await f.approve();assert.deepEqual(f.calls,[staff.email]);assert.equal(result.application.status,'approved');assert.equal(result.loginInvitation.status,'smtp_accepted');assert.equal(f.db.values.get('clinicPartnerMembers/'+staff.uid).loginInvitation.status,'smtp_accepted');assert.equal((await f.service.invitationApplications()).length,0);
});
test('rejection and unconfirmed approval never send an invitation',async()=>{
 const f=await fixture();await assert.rejects(f.service.review(admin,staff.uid,{status:'approved',clinicId:'clinic-a',confirmed:false}),{status:400});await f.service.review(admin,staff.uid,{status:'rejected',confirmed:true,rejectionReason:'content_mismatch'});assert.equal(f.calls.length,0);await assert.rejects(f.service.sendInvitation(admin,staff.uid),{status:409});
});
test('email failure preserves approval and can be retried after reloading service',async()=>{
 const f=await fixture(async()=>{throw Error('provider-secret');});const result=await f.approve();assert.equal(result.application.status,'approved');assert.equal(result.loginInvitation.status,'failed');assert.equal((await f.service.invitationApplications())[0].uid,staff.uid);assert.ok(!JSON.stringify(result).includes('provider-secret'));
 const calls=[];const restarted=createPartnerService(f.db,{sendLoginInvitation:async email=>calls.push(email)});const retried=await restarted.sendInvitation(admin,staff.uid);assert.deepEqual(calls,[staff.email]);assert.equal(retried.loginInvitation.status,'smtp_accepted');assert.equal((await restarted.invitationApplications()).length,0);
});
test('concurrent retries are claimed once and recently sent emails are throttled',async()=>{
 let finish;const f=await fixture(async()=>new Promise(resolve=>finish=resolve));const approval=f.approve();while(!finish)await new Promise(setImmediate);assert.equal((await f.service.sendInvitation(admin,staff.uid)).loginInvitation.status,'sending');finish();await approval;assert.equal(f.calls.length,1);await assert.rejects(f.service.sendInvitation(admin,staff.uid),{status:429});
});
test('revoked members cannot receive another invitation',async()=>{
 const f=await fixture();await f.approve();await f.service.review(admin,staff.uid,{status:'revoked',confirmed:true});await assert.rejects(f.service.sendInvitation(admin,staff.uid),{status:409});assert.equal(f.calls.length,1);
});
test('invitation API requires administrator authentication before sending',async()=>{
 const f=await fixture();await f.approve();const before=f.calls.length;
 const handler=createPartnerHandler({service:f.service,adminAuthenticate:async()=>{throw Object.assign(Error('denied'),{status:403});}});
 const request=new EventEmitter();request.method='POST';request.url='/api/admin/clinic-partners/new-staff/login-invitation';request.headers={};assert.equal((await handler(request)).status,403);assert.equal(f.calls.length,before);
});
test('SMTP sender generates a login link and only reports acceptance for the intended recipient',async()=>{
 const calls=[];const link='https://project.test.firebaseapp.com/__/auth/action?mode=signIn&oobCode=one-time&apiKey=public&continueUrl=https%3A%2F%2Fapp.example%2Fclinic-partner-login.html';
 const env={CLINIC_PARTNER_PUBLIC_ORIGIN:'https://app.example',FIREBASE_PROJECT_ID:'project.test',CLINIC_INVITATION_SMTP_PASSWORD:'fixture'};
 const auth={generateSignInWithEmailLink:async(email,settings)=>{calls.push({email,settings});return link;}};
 let mail;
 const send=createClinicInvitationSender({env,auth,createTransport:()=>({sendMail:async message=>{mail=message;return {accepted:[staff.email]};}})});
 assert.equal(await send(staff.email),undefined);
 assert.deepEqual(calls,[{email:staff.email,settings:{url:'https://app.example/clinic-partner-login.html',handleCodeInApp:true}}]);
 assert.equal(mail.to,staff.email);assert.match(mail.text,/https:\/\/app\.example\/clinic-partner-login\.html\?mode=signIn/);assert.doesNotMatch(mail.text,/firebaseapp\.com/);
 await assert.rejects(send('bad email'),/Invalid invitation email/);
 const rejected=createClinicInvitationSender({env,auth,createTransport:()=>({sendMail:async()=>({accepted:[]})})});
 await assert.rejects(rejected(staff.email),/not accepted/);
 assert.equal(createClinicInvitationSender({env:{},auth,createTransport:()=>{throw Error('unexpected');}}),undefined);
});
test('invitation link lands directly on the clinic page and rejects altered actions',()=>{
 const base=new URL('https://app.example');
 const raw='https://project.test.firebaseapp.com/__/auth/action?mode=signIn&oobCode=private&apiKey=public&continueUrl=https%3A%2F%2Fapp.example%2Fclinic-partner-login.html';
 const direct=directClinicLoginLink(raw,base,'project.test');
 assert.equal(new URL(direct).origin,base.origin);assert.equal(new URL(direct).searchParams.get('mode'),'signIn');
 for(const changed of [raw.replace('mode=signIn','mode=resetPassword'),raw.replace('app.example%2Fclinic','other.example%2Fclinic'),raw.replace('project.test.firebaseapp.com','evil.example')]) assert.throws(()=>directClinicLoginLink(changed,base,'project.test'));
});

test('registration completion waits for approval without requesting a login email',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');const source=fs.readFileSync(require.resolve('../clinic-partner-auth.js'),'utf8');const start=source.indexOf('async function applySaved()'),end=source.indexOf('async function completeEmailLogin()',start);const calls=[];const nodes=new Map();const form={elements:Object.fromEntries(['clinicName','addressArea','streetAddress','buildingName','postalCode','officialUrl','phone','name'].map(key=>[key,{value:'test'}])),reportValidity:()=>true};nodes.set('partner-register-form',form);
 const get=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,textContent:'',focus(){}});return nodes.get(id);};
 const context={auth:()=>({currentUser:{uid:'staff'},refreshSession:async()=>true}),$:get,api:async path=>{calls.push(path);return {};},sessionStorage:{removeItem(){}},draftKey:'draft',renderAccount(){},sendLoginNotice:async()=>{throw Error('must not send before approval');}};vm.createContext(context);vm.runInContext(source.slice(start,end),context);assert.equal(await vm.runInContext('applySaved()',context),true);assert.deepEqual(calls,['/api/partner/apply']);assert.match(get('login-email-status').textContent,/承認後/);
});

test('approving a new clinic needs no registered clinic and creates its records before sending',async()=>{
 const f=await fixture();const result=await f.service.review(admin,staff.uid,{status:'approved',confirmed:true});const cid=result.application.clinicId;
 assert.match(cid,/^partner-[a-f0-9]{32}$/);assert.notEqual(cid,'clinic-a');const listing=f.db.values.get('clinics/'+cid),management=f.db.values.get('clinicPartnerClinics/'+cid);
 assert.equal(listing.name,'Test Clinic');assert.equal(listing.address,'Test address');assert.equal(listing.publicationStatus,'draft');assert.equal(listing.createdByPartnerUid,staff.uid);assert.deepEqual(listing.pricing,[]);assert.equal(management.name,'Test Clinic');assert.equal(management.status,'active');assert.equal(management.settings.enabled,false);assert.equal(result.loginInvitation.status,'smtp_accepted');assert.deepEqual(f.calls,[staff.email]);
});
test('concurrent approval does not create duplicate new clinics or duplicate invitations',async()=>{
 const f=await fixture();const results=await Promise.allSettled([f.service.review(admin,staff.uid,{status:'approved',confirmed:true}),f.service.review(admin,staff.uid,{status:'approved',confirmed:true})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.status,409);assert.equal([...f.db.values.keys()].filter(k=>k.startsWith('clinics/partner-')).length,1);assert.equal([...f.db.values.keys()].filter(k=>k.startsWith('clinicPartnerClinics/partner-')).length,1);assert.equal(f.calls.length,1);
});
test('a failed approval transaction leaves no newly created clinic and sends no invitation',async()=>{
 const f=await fixture(),original=f.db.runTransaction.bind(f.db);f.db.runTransaction=fn=>original(async tx=>{await fn(tx);throw Error('commit failed');});await assert.rejects(f.service.review(admin,staff.uid,{status:'approved',confirmed:true}),/commit failed/);assert.equal(f.db.values.get('clinicPartnerMembers/'+staff.uid).status,'pending');assert.equal([...f.db.values.keys()].filter(k=>k.startsWith('clinics/partner-')||k.startsWith('clinicPartnerClinics/partner-')).length,0);assert.equal(f.calls.length,0);
});
test('approval screen creates a new clinic without a clinic search or selector',()=>{
 const fs=require('node:fs');const js=fs.readFileSync(require.resolve('../admin/clinic-partners.js'),'utf8');assert.doesNotMatch(js,/院を検索|紐付けるクリニック|select\.value|clinicId: select/);assert.match(js,/新しいクリニックとして承認/);
});
