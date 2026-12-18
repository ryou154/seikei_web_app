const test = require('node:test');
const assert = require('node:assert/strict');
const { database } = require('./helpers/clinic-partner-memory');
const { createPartnerService } = require('../clinic-partner-service');
const { createApplicationInformationExtractor } = require('../clinic-partner-official-import');
const identity = { uid: 'import-staff', email: 'staff@example.invalid' };
const input = { clinicName: 'Test Clinic', name: 'Staff', phone: '000', officialUrl: 'https://example.invalid/' };

test('application is saved before extraction and candidates remain private until review', async () => {
  const db = database();
  const service = createPartnerService(db, { extractApplicationInformation: async application => {
    assert.equal(db.values.get('clinicPartnerMembers/' + identity.uid).status, 'pending');
    assert.equal(application.officialUrl, input.officialUrl);
    return { extraction: { treatments: ['二重埋没法'], pricing: [{ treatment: '二重埋没法', price: 100000 }], html: { errors: [] } } };
  } });
  const result = await service.apply(identity, input);
  assert.equal(result.application.officialImport.status, 'completed');
  assert.equal(result.application.officialImport.verificationStatus, 'needs_review');
  assert.equal([...db.values.keys()].some(key => key.startsWith('clinics/')), false);
  const approved = await service.review({ uid: 'admin' }, identity.uid, { status: 'approved', confirmed: true });
  const cid = approved.application.clinicId;
  assert.equal(db.values.get('clinicPartnerClinics/' + cid).officialImport.status, 'completed');
  assert.equal(db.values.get('clinics/' + cid).publicationStatus, 'draft');
  const member = db.values.get('clinicPartnerMembers/' + identity.uid);
  db.values.set('clinicPartnerMembers/' + identity.uid, { ...member, passwordChangeRequired: false });
  const details = await service.profile(identity.uid);
  assert.equal(details.officialImport.status, 'completed');
  assert.equal(details.officialImport.extraction.pricing[0].treatment, '二重埋没法');
  await assert.rejects(service.profile('other-staff'), {status:403});
});

test('crawl errors do not lose applications and private provider errors are not saved', async () => {
  const db = database(), service = createPartnerService(db, { extractApplicationInformation: async () => { throw Error('internal secret'); } });
  const result = await service.apply(identity, input);
  assert.equal(result.application.status, 'pending');
  assert.equal(result.application.officialImport.status, 'failed');
  assert.ok(!JSON.stringify(result).includes('internal secret'));
});

test('no-website applications skip collection', async () => {
  const service = createPartnerService(database(), { extractApplicationInformation: () => { throw Error('must not run'); } });
  const result = await service.apply(identity, { ...input, noWebsite: true, officialUrl: '' });
  assert.equal(result.application.officialImport, undefined);
});

test('collector uses limited static pages and a fresh guarded extractor', async () => {
  let count = 0;
  const extract = createApplicationInformationExtractor({ createExtractor: options => {
    count++;
    assert.equal(options.maxPages, 4);
    assert.equal(options.renderJs, false);
    assert.equal(options.ocr, false);
    return async source => { assert.equal(source.sharedDomain, true); return { extraction: {} }; };
  } });
  await extract(input); await extract(input);
  assert.equal(count, 2);
});

test('refresh fills missing fields from official evidence, keeps manual changes and never publishes automatically',async()=>{
 const db=database();let refreshing=false,failRefresh=false;
 const extraction={treatments:[{name:'鼻尖形成',parts:['鼻']}],pricing:[{treatment:'鼻尖形成',displayPrice:'550,000円(税込)',sourceUrl:'https://example.invalid/nose/',conditions:[]}],html:{errors:[]}};
 const service=createPartnerService(db,{passwordVerifier:async()=>({email:identity.email,passwordUpdatedAt:Date.now()+1000}),extractApplicationInformation:async()=>{
   if(failRefresh)throw Error('private error');
   if(refreshing)return {extraction:{...extraction,treatmentEvidence:[{name:'鼻尖形成',sourceUrl:'https://example.invalid/nose/',parts:['鼻'],priceOptions:[{kind:'regular',label:'通常料金',amount:550000,amountMax:550000,conditions:'税込',sourceUrl:'https://example.invalid/nose/'}],risk:'腫れ・内出血',riskSources:[{sourceUrl:'https://example.invalid/nose/',heading:'鼻尖形成のリスク'}]}]}};
   return {extraction};
 }});
 await service.apply(identity,input);
 const approved=await service.review({uid:'admin'},identity.uid,{status:'approved',confirmed:true});
 await service.completePasswordChange(identity);
 const before=(await service.profile(identity.uid)).profile;
 before.basic.description='担当者の入力';before.treatments[0].price=999000;
 await service.profile(identity.uid,before);
 refreshing=true;
 const result=await service.refreshOfficialImport(identity.uid);
 assert.equal(result.profile.treatments[0].price,999000);
 assert.equal(result.profile.treatments[0].risk,'腫れ・内出血');
 assert.equal(result.profile.treatments[0].priceOptions[0].amount,550000);
 assert.equal(result.profile.basic.description,'担当者の入力');
 assert.equal(db.values.get('clinics/'+approved.application.clinicId).publicationStatus,'draft');
 const saved=JSON.stringify(result.profile);failRefresh=true;
 await assert.rejects(service.refreshOfficialImport(identity.uid),{status:503});
 assert.equal(JSON.stringify((await service.profile(identity.uid)).profile),saved);
 await assert.rejects(service.refreshOfficialImport('other-user'),{status:403});
});
