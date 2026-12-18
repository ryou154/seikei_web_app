const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {database}=require('./helpers/clinic-partner-memory');
const {createPartnerService}=require('../clinic-partner-service');
test('email-link password change needs Firebase proof of a new password without a temporary step',async()=>{
 const db=database(),identity={uid:'staff',email:'staff@example.invalid'};
 const baseline=Date.now();let updatedAt=baseline;
 db.values.set('clinicPartnerMembers/staff',{...identity,status:'approved',clinicId:'clinic',passwordChangeRequired:true,passwordChangeRequiredAt:new Date(baseline).toISOString(),temporaryPasswordPhase:'issuing'});
 const service=createPartnerService(db,{passwordVerifier:async()=>({email:identity.email,passwordUpdatedAt:updatedAt})});
 await assert.rejects(service.completePasswordChange(identity),{status:428});
 updatedAt++;
 await service.completePasswordChange(identity);
 assert.equal(db.values.get('clinicPartnerMembers/staff').passwordChangeRequired,false);
});
test('email-link screen enables the new-password form directly and submits one password update',async()=>{
 const nodes=new Map(),events={},calls=[];
 const get=id=>{if(!nodes.has(id))nodes.set(id,{disabled:true,hidden:false,textContent:'',addEventListener:(event,fn)=>events[id+':'+event]=fn});return nodes.get(id);};
 const form=get('clinic-password-form');form.elements={password:{value:'test-only-new-password',disabled:false},confirmation:{value:'test-only-new-password',disabled:false}};form.reportValidity=()=>true;form.reset=()=>{};
 const user={email:'staff@example.invalid',getIdToken:async()=>calls.push('token')};
 const app={uid:'staff',email:user.email,currentUser:user,firebaseSdk:{updatePassword:async()=>calls.push('update'),reauthenticateWithCredential:async()=>calls.push('reauth'),EmailAuthProvider:{credential:()=>({})}}};
 const context={$:get,api:async path=>{calls.push(path);if(path.endsWith('/complete')&&!calls.includes('update'))throw Object.assign(Error('not changed'),{status:428});return {application:{status:'approved',passwordChangeRequired:true}};},validateNewPassword:()=>'',URLSearchParams,location:{search:'?from=email',replace:path=>calls.push(path)},window:{AppAuth:app,addEventListener(){}}};
 vm.createContext(context);
 const source=fs.readFileSync(require.resolve('../clinic-partner-password.js'),'utf8').replace(/^import .*\r?\n/gm,'');
 vm.runInContext(source,context);await new Promise(setImmediate);
 assert.equal(get('password-controls').disabled,false);assert.equal(form.hidden,false);
 await events['clinic-password-form:submit']({preventDefault(){},currentTarget:form});
 assert.equal(calls.filter(c=>c==='update').length,1);assert.ok(calls.includes('/api/partner/password/complete'));assert.ok(calls.includes('clinic-partner.html'));
 assert.equal(calls.some(c=>c.includes('temporary')),false);
});

test('completed password skips reset even from email; interrupted completion is recovered only with server proof',async()=>{
 for(const mode of ['completed','recover','unchanged','unavailable']) {
  const nodes=new Map(),calls=[];
  const get=id=>{if(!nodes.has(id))nodes.set(id,{disabled:true,textContent:'',addEventListener(){}});return nodes.get(id);};
  const app={uid:'staff',email:'staff@example.invalid'};
  const context={$:get,api:async path=>{
   calls.push(path);
   if(path.endsWith('/session'))return {application:{passwordChangeRequired:mode!=='completed'}};
   if(mode==='unchanged')throw Object.assign(Error('not changed'),{status:428});
   if(mode==='unavailable')throw Object.assign(Error('connection failed'),{status:503});
   return {passwordChangeRequired:false};
  },URLSearchParams,location:{search:'?from=email',replace:path=>calls.push(path)},window:{AppAuth:app,addEventListener(){}}};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(require.resolve('../clinic-partner-password.js'),'utf8').replace(/^import .*\r?\n/gm,''),context);
  await new Promise(setImmediate);
  assert.equal(calls.includes('clinic-partner.html'),['completed','recover'].includes(mode));
  assert.equal(get('password-controls').disabled,mode!=='unchanged');
  if(mode==='completed')assert.equal(calls.includes('/api/partner/password/complete'),false);
  if(mode==='unavailable')assert.match(get('auth-status').textContent,/connection failed/);
 }
});
