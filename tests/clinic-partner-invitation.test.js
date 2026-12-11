const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {createPartnerService}=require('../clinic-partner-service');
const {createPartnerHandler}=require('../clinic-partner-api');
const {createClinicInvitationSender}=require('../clinic-partner-invitation');
const {database}=require('./helpers/clinic-partner-memory');
const admin={uid:'admin'},staff={uid:'new-staff',email:'staff@example.invalid'};
async function fixture(sender) {
 const db=database();const calls=[];
 const service=createPartnerService(db,{sendLoginInvitation:async email=>{calls.push(email);assert.equal(db.values.get('clinicPartnerMembers/'+staff.uid).status,'approved');if(sender)await sender(email,db);}});
 db.values.set('clinics/clinic-a',{name:'Clinic A',publicationStatus:'published'});
 await service.apply(staff,{clinicName:'Test Clinic',name:'Test Staff',phone:'0000000000',officialUrl:'https://clinic.example',address:'Test address'});
 return {db,service,calls,approve:()=>service.review(admin,staff.uid,{confirmed:true,status:'approved',clinicId:'clinic-a'})};
}
test('application sends no invitation; only committed approval sends to stored applicant email',async()=>{
 const f=await fixture();assert.equal(f.calls.length,0);const result=await f.approve();assert.deepEqual(f.calls,[staff.email]);assert.equal(result.application.status,'approved');assert.equal(result.loginInvitation.status,'sent');assert.equal(f.db.values.get('clinicPartnerMembers/'+staff.uid).loginInvitation.status,'sent');assert.equal((await f.service.invitationApplications()).length,0);
});
test('rejection and unconfirmed approval never send an invitation',async()=>{
 const f=await fixture();await assert.rejects(f.service.review(admin,staff.uid,{status:'approved',clinicId:'clinic-a',confirmed:false}),{status:400});await f.service.review(admin,staff.uid,{status:'rejected',confirmed:true});assert.equal(f.calls.length,0);await assert.rejects(f.service.sendInvitation(admin,staff.uid),{status:409});
});
test('email failure preserves approval and can be retried after reloading service',async()=>{
 const f=await fixture(async()=>{throw Error('provider-secret');});const result=await f.approve();assert.equal(result.application.status,'approved');assert.equal(result.loginInvitation.status,'failed');assert.equal((await f.service.invitationApplications())[0].uid,staff.uid);assert.ok(!JSON.stringify(result).includes('provider-secret'));
 const calls=[];const restarted=createPartnerService(f.db,{sendLoginInvitation:async email=>calls.push(email)});const retried=await restarted.sendInvitation(admin,staff.uid);assert.deepEqual(calls,[staff.email]);assert.equal(retried.loginInvitation.status,'sent');assert.equal((await restarted.invitationApplications()).length,0);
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
test('Firebase sender uses a fixed login URL and only the stored destination, without returning action links',async()=>{
 const calls=[];const send=createClinicInvitationSender({origin:'https://app.example',apiKey:'test-key',request:async(url,options)=>{calls.push({url,options});return {ok:true};}});
 assert.equal(await send(staff.email),undefined);const body=JSON.parse(calls[0].options.body);assert.deepEqual(body,{requestType:'EMAIL_SIGNIN',email:staff.email,continueUrl:'https://app.example/clinic-partner-login.html',canHandleCodeInApp:true});assert.equal(calls[0].options.headers['X-Firebase-Locale'],'ja');
 const fail=createClinicInvitationSender({request:async()=>({ok:false})});await assert.rejects(fail(staff.email),/delivery request failed/);
 await assert.rejects(send('bad email'),/Invalid invitation email/);assert.equal(calls.length,1);
});

test('registration completion waits for approval without requesting a login email',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');const source=fs.readFileSync(require.resolve('../clinic-partner-auth.js'),'utf8');const start=source.indexOf('async function applySaved()'),end=source.indexOf('async function completeEmailLogin()',start);const calls=[];const nodes=new Map();const form={elements:Object.fromEntries(['clinicName','addressArea','streetAddress','buildingName','postalCode','officialUrl','phone','name'].map(key=>[key,{value:'test'}])),reportValidity:()=>true};nodes.set('partner-register-form',form);
 const get=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,textContent:'',focus(){}});return nodes.get(id);};
 const context={auth:()=>({currentUser:{uid:'staff'},refreshSession:async()=>true}),$:get,api:async path=>{calls.push(path);return {};},sessionStorage:{removeItem(){}},draftKey:'draft',renderAccount(){},sendLoginNotice:async()=>{throw Error('must not send before approval');}};vm.createContext(context);vm.runInContext(source.slice(start,end),context);assert.equal(await vm.runInContext('applySaved()',context),true);assert.deepEqual(calls,['/api/partner/apply']);assert.match(get('login-email-status').textContent,/承認後/);
});
