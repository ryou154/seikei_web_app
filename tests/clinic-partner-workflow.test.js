const test=require('node:test'),assert=require('node:assert/strict');
const {database}=require('./helpers/clinic-partner-memory');
const {createPartnerService,today,shift,normalizeSettings}=require('../clinic-partner-service');
const {createClinicAdminStore}=require('../clinic-admin');
const {createClinicStore,matchesFilters}=require('../clinic-store');
const {buildRejectionMail}=require('../clinic-partner-rejection-mail');
const {importedProfile}=require('../clinic-partner-import-profile');
const input={email:'new@example.invalid',clinicName:'新規テスト院',name:'担当者',phone:'000',address:'大阪府大阪市北区1',noWebsite:true,officialUrl:'',confirmed:true,termsAccepted:true,termsVersion:'clinic-application-draft-2026-12-17'};
const settings={enabled:true,start:'10:00',end:'18:00',closedDates:[],closedWeekdays:[],capacity:2,services:[{id:'consult',name:'相談',duration:60}]};
async function fixture(options={}) {
 const db=database(), notices=[];
 const service=createPartnerService(db,{resolveApplicant:async email=>({uid:'staff',email}),ensureApplicationAccount:async()=>{},
   sendLoginInvitation:async email=>notices.push(email),passwordVerifier:async()=>({email:input.email,passwordUpdatedAt:Date.now()+1000}),...options});
 await service.submitApplication(input);
 const approved=await service.review({uid:'admin'},'staff',{status:'approved',confirmed:true});
 await service.completePasswordChange({uid:'staff',email:input.email});
 return {db,service,cid:approved.application.clinicId,notices};
}
test('new clinic appears in administration as a draft, publishes only complete data, and can receive capacity-limited bookings',async()=>{
 const {db,service,cid,notices}=await fixture();
 assert.deepEqual(notices,[input.email]);
 assert.equal((await createClinicAdminStore(db).get(cid)).publicationStatus,'draft');
 let profile=(await service.profile('staff')).profile;
 profile.basic.hours='10:00〜18:00';
 profile.treatments=[{id:'t',name:'二重埋没法',part:'二重',price:50000,days:7,conditions:'税込・両目',risk:'腫れ・内出血'}];
 assert.equal((await service.profile('staff',profile)).profile.publicationStatus,'published');
 assert.equal((await createClinicAdminStore(db).get(cid)).openingHours,'10:00〜18:00');
 assert.equal(matchesFilters(db.values.get('clinics/'+cid),{part:'二重',budget:60000,days:14}),true);
 await service.settings('staff',settings);
 const date=shift(today(),1), base={clinicId:cid,date,time:'11:00',serviceId:'consult',shareHistory:false};
 const patients=Array.from({length:3},(_,i)=>({uid:'patient-'+i,email:'patient'+i+'@example.invalid'}));
 for(const patient of patients) await service.savePatientProfile(patient.uid,{name:patient.uid,phone:'000',history:[]});
 const results=await Promise.allSettled(patients.map((patient,i)=>service.book(patient,base,'capacity-test-key-'+i)));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,2);
 assert.equal(results.filter(r=>r.status==='rejected'&&r.reason.status===409).length,1);
 assert.equal((await service.availability(patients[0],cid,date,'consult')).slots.includes('11:30'),false);
 const reserved=results[0].value.booking;
 assert.equal((await service.book(patients[0],base,'capacity-test-key-0')).booking.id,reserved.id);
 const mine=await service.mine(patients[0].uid);
 assert.equal(mine.bookings[0].date,date);assert.equal(mine.bookings[0].time,'11:00');assert.equal(mine.bookings[0].clinicName,input.clinicName);
 assert.equal((await service.mine('unrelated')).bookings.length,0);
 await service.changeStatus(patients[0],reserved.id,'cancelled',false);
 assert.equal((await service.availability(patients[2],cid,date,'consult')).slots.includes('11:00'),true);
 await service.book(patients[2],base,'capacity-retry-key');
 const removed=await createClinicAdminStore(db).remove(cid,{uid:'admin'});
 assert.equal(removed.deleted,true);
 assert.equal(await createClinicStore(db).get(cid),null);
 await assert.rejects(service.availability(patients[0],cid,date,'consult'),{status:404});
 await assert.rejects(service.settings('staff',settings),{status:409});
 await assert.rejects(service.profile('staff',profile),{status:409});
 assert.equal((await service.mine(patients[2].uid)).bookings.length,1);
 assert.equal((await service.month('staff',date.slice(0,7))).bookings.length,3);
});
test('capacity validation and overlapping durations respect all occupied half-hour intervals',()=>{
 for(const capacity of [0,-1,101,1.5,'2']) assert.throws(()=>normalizeSettings({...settings,capacity}),/受付人数/);
 assert.equal(normalizeSettings({...settings,capacity:undefined}).capacity,1);
 const {fits}=require('../clinic-partner-service'), date=shift(today(),1);
 const day={bookings:{a:{id:'a',time:'11:00',duration:60,status:'requested'},b:{id:'b',time:'12:00',duration:60,status:'confirmed'}}};
 assert.equal(fits({...settings,capacity:1},day,date,'11:30',60),false);
 assert.equal(fits(settings,day,date,'11:30',60),true);
});
test('rejection email contains the reason and a clean reapplication URL; rejected history survives resubmission',async()=>{
 const db=database(),mails=[],service=createPartnerService(db,{resolveApplicant:async email=>({uid:'staff',email}),sendRejectionNotice:async mail=>mails.push(mail)});
 await service.submitApplication(input);
 await service.review({uid:'admin'},'staff',{status:'rejected',confirmed:true,rejectionReason:'other',rejectionReasonOther:'住所を修正してください'});
 assert.equal(mails.length,1);assert.match(mails[0].text,/住所を修正してください/);
 assert.match(mails[0].text,/https:\/\/[^\s]+\/clinic-partner-register\.html/);
 const original=(await service.rejectedApplications())[0].id;
 await service.submitApplication({...input,address:'大阪府大阪市北区2'});
 assert.equal((await service.rejectedApplications())[0].id,original);
 assert.equal(db.values.get('clinicPartnerMembers/staff').status,'pending');
});
test('scraped information populates editable draft fields without inventing missing prices or risks',()=>{
 const profile=importedProfile({name:'院',officialImport:{extraction:{openingHours:['10時〜18時'],treatments:[{name:'二重埋没法',parts:['二重']},{name:'鼻尖形成',parts:['鼻']}],
 pricing:[{treatment:'二重埋没法',amountMin:55000,displayPrice:'55,000円',conditions:['税込'],scope:'group'}],doctors:[{name:'医師',qualifications:['専門医']} ]}}});
 assert.equal(profile.basic.hours,'10時〜18時');assert.equal(profile.treatments[0].price,55000);
 assert.equal(profile.treatments[0].part,'二重');assert.match(profile.treatments[0].conditions,/この院での適用/);
 assert.equal(profile.treatments[1].price,null);assert.equal(profile.treatments[1].risk,'');assert.equal(profile.doctors[0].name,'医師');
});
