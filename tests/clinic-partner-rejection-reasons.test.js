const test=require('node:test'),assert=require('node:assert/strict');
const {database}=require('./helpers/clinic-partner-memory');
const {createPartnerService,REJECTION_REASONS}=require('../clinic-partner-service');
const admin={uid:'admin',email:'admin@example.invalid'},identity={uid:'staff',email:'staff@example.invalid'};
async function fixture(){const db=database(),service=createPartnerService(db);const input={clinicName:'Clinic',name:'Staff',phone:'000',officialUrl:'https://clinic.example.invalid'};await service.apply(identity,input);return {db,service,input,reject:body=>service.review(admin,identity.uid,{status:'rejected',confirmed:true,...body})};}
test('all listed rejection reasons are validated and frozen in history',async()=>{
 assert.equal(Object.keys(REJECTION_REASONS).length,10);
 for(const [code,label] of Object.entries(REJECTION_REASONS)){const f=await fixture();await f.reject({rejectionReason:code,...(code==='other'?{rejectionReasonOther:'別の理由'}:{})});const [record]=await f.service.rejectedApplications();assert.equal(record.rejectionReason,code);assert.equal(record.rejectionReasonLabel,label);assert.equal(record.rejectionReasonOther,code==='other'?'別の理由':'');}
});
test('missing, unsupported and non-string reasons reject without changing the application',async()=>{
 for(const reason of [undefined,'invalid',['other'],{},null]){const f=await fixture();await assert.rejects(f.reject({rejectionReason:reason}),{status:400});assert.equal(f.db.values.get('clinicPartnerMembers/staff').status,'pending');assert.equal((await f.service.rejectedApplications()).length,0);}
});
test('Other requires a nonempty reason of at most 1000 characters',async()=>{
 for(const value of [undefined,'','   ','x'.repeat(1001),12]){const f=await fixture();await assert.rejects(f.reject({rejectionReason:'other',rejectionReasonOther:value}),{status:400});}
 const f=await fixture();await f.reject({rejectionReason:'other',rejectionReasonOther:'  具体的な理由  '});assert.equal((await f.service.rejectedApplications())[0].rejectionReasonOther,'具体的な理由');await f.service.apply(identity,{...f.input,clinicName:'Reapplied Clinic'});assert.equal((await f.service.rejectedApplications())[0].rejectionReasonOther,'具体的な理由');
});
test('standard reasons do not retain hidden Other text',async()=>{const f=await fixture();await f.reject({rejectionReason:'incomplete',rejectionReasonOther:'unused'});assert.equal((await f.service.rejectedApplications())[0].rejectionReasonOther,'');});
