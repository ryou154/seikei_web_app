const test=require('node:test'),assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {database}=require('./helpers/clinic-partner-memory');
const {createPartnerService}=require('../clinic-partner-service');
const {createPartnerHandler}=require('../clinic-partner-api');
const body={email:'staff@example.invalid',clinicName:'申請テスト院',name:'担当者',phone:'000',noWebsite:true,officialUrl:'',confirmed:true,termsAccepted:true,termsVersion:'clinic-application-draft-2026-12-17'};
test('public submission saves a pending application without login or creating an auth account; approval provisions then sends mail',async()=>{
 const db=database(),calls=[];
 const service=createPartnerService(db,{resolveApplicant:async email=>({uid:'app-test',email}),ensureApplicationAccount:async a=>calls.push('create:'+a.uid),sendLoginInvitation:async email=>calls.push('mail:'+email)});
 const handler=createPartnerHandler({service,authenticate:async()=>{throw Error('must not authenticate public submission');}});
 const request=Readable.from([Buffer.from(JSON.stringify({...body,uid:'spoof',status:'approved'}))]);request.url='/api/partner/applications';request.method='POST';request.headers={'content-type':'application/json'};
 const response=await handler(request);
 assert.equal(response.status,202);assert.equal(response.data.submitted,true);assert.equal(response.data.application,undefined);
 const pending=db.values.get('clinicPartnerMembers/app-test');
 assert.equal(pending.status,'pending');assert.equal(pending.applicationOnly,true);assert.deepEqual(calls,[]);
 assert.equal(pending.termsConsent.version,body.termsVersion);assert.ok(Number.isFinite(Date.parse(pending.termsConsent.acceptedAt)));
 await assert.rejects(service.submitApplication(body),{status:409});
 await service.review({uid:'admin'},'app-test',{status:'approved',confirmed:true});
 assert.deepEqual(calls,['create:app-test','mail:staff@example.invalid']);
});

test('public application rejects missing, false, forged or stale consent before resolving identity',async()=>{
 const db=database();
 const service=createPartnerService(db,{resolveApplicant:async()=>{throw Error('must not resolve without consent');}});
 for(const patch of [{termsAccepted:undefined},{termsAccepted:false},{termsAccepted:'true'},{termsVersion:undefined},{termsVersion:'old'}]) {
   await assert.rejects(service.submitApplication({...body,...patch}),{status:400});
 }
 assert.equal(db.values.size,0);
});
test('rejected applications never provision an account or send login invitations',async()=>{
 const service=createPartnerService(database(),{resolveApplicant:async email=>({uid:'reject-test',email}),ensureApplicationAccount:async()=>{throw Error('must not create');}});
 await assert.rejects(service.submitApplication({...body,email:'invalid'}),{status:400});
 await assert.rejects(service.submitApplication({...body,confirmed:false}),{status:400});
 await service.submitApplication(body);
 await service.review({uid:'admin'},'reject-test',{status:'rejected',confirmed:true,rejectionReason:'incomplete'});
});
