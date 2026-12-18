const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(fetch) {
 const nodes=new Map(),listeners={};
 const get=id=>{if(!nodes.has(id))nodes.set(id,{disabled:true,hidden:false,textContent:'',addEventListener:(event,handler)=>listeners[id+':'+event]=handler});return nodes.get(id);};
 const form=get('partner-register-form');
 form.elements={officialUrl:{value:'https://unused.invalid'},noWebsite:{checked:true,addEventListener(){}},confirmed:{checked:true}};
 form.reportValidity=()=>true;
 const context={document:{getElementById:get},fetch,FormData:class{*[Symbol.iterator](){yield ['email','staff@example.invalid'];yield ['officialUrl','https://unused.invalid'];yield ['termsVersion','clinic-application-draft-2026-12-17'];}}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../clinic-partner-application.js'),'utf8'),context);
 return {get,form,submit:()=>listeners['partner-register-form:submit']({preventDefault(){}})};
}
test('public form sends only an application with no auth dependency or session credentials',async()=>{
 let sent;
 const f=fixture(async(path,options)=>{sent={path,options};return {ok:true,json:async()=>({message:'申請を受け付けました'})};});
 assert.equal(f.get('auth-controls').disabled,false);
 assert.equal(f.form.elements.officialUrl.required,false);
 await f.submit();
 assert.equal(sent.path,'/api/partner/applications');assert.equal(sent.options.credentials,'omit');
 const body=JSON.parse(sent.options.body);assert.equal(body.noWebsite,true);assert.equal(body.officialUrl,'');assert.equal(body.confirmed,true);
 assert.equal(body.termsAccepted,true);assert.equal(body.termsVersion,'clinic-application-draft-2026-12-17');
 assert.equal(f.form.hidden,true);assert.match(f.get('auth-status').textContent,/受け付け/);
});

test('unchecked consent prevents submission even when validity is bypassed',async()=>{
 const f=fixture(async()=>{throw Error('must not send');});
 f.form.elements.confirmed.checked=false;
 await f.submit();
 assert.match(f.get('partner-auth-error').textContent,/同意してください/);
 assert.equal(f.form.hidden,false);
});
test('failed applications keep the form available for correction and retry',async()=>{
 const f=fixture(async()=>({ok:false,json:async()=>({error:'入力を確認してください'})}));
 await f.submit();
 assert.equal(f.form.hidden,false);assert.equal(f.get('register-submit').disabled,false);assert.match(f.get('partner-auth-error').textContent,/入力/);
});
