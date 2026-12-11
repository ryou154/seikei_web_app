const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(entries){
 const nodes=new Map(),events={},calls=[];
 const element=(tag='div',text='',className='')=>({tag,textContent:text||'',className,children:[],listeners:{},open:false,value:'',reportValidity:()=>true,append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;},addEventListener(type,fn){this.listeners[type]=fn;},showModal(){this.open=true;},close(){this.open=false;this.listeners.close?.();},set innerHTML(_){throw Error('unsafe HTML');}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 const context={$:get,el:element,button:(text,fn,cls)=>{const node=element('button',text,cls);node.type='button';node.listeners.click=fn;return node;},confirm:()=>true,api:async(path,options)=>{calls.push({path,options});return {applications:[],invitationApplications:[],rejections:entries};},window:{AppAuth:{uid:'admin'},addEventListener:(event,fn)=>events[event]=fn}};
 const source=fs.readFileSync(require.resolve('../admin/clinic-partners.js'),'utf8').replace(/^import .*;\r?\n/gm,'').replace('if (window.AppAuth?.uid) void load();','');vm.createContext(context);vm.runInContext(source,context);
 return {get,events,context,calls,load:()=>vm.runInContext('load()',context)};
}
const flat=node=>[node.textContent,...node.children.map(flat)].join(' ');
const record={clinicName:'Clinic Name',name:'Applicant',email:'staff@example.invalid',phone:'000-0000',address:'Test Address',postalCode:'0000000',officialUrl:'https://clinic.example.invalid',appliedAt:'2026-01-01T00:00:00Z',rejectedAt:'2026-01-02T00:00:00Z',reviewedByEmail:'admin@example.invalid'};
test('rejection list shows only clinic names and a click opens the matching details modal',async()=>{
 const s=setup([record,{...record,email:'second@example.invalid'}]);await s.load();const rows=s.get('rejection-list').children;assert.equal(rows.length,2);assert.equal(rows[0].tag,'button');assert.equal(flat(rows[0]),'Clinic Name');assert.equal(s.get('rejection-detail-dialog').open,false);
 rows[0].listeners.click();assert.equal(s.get('rejection-detail-dialog').open,true);assert.equal(s.get('rejection-detail-title').textContent,'Clinic Name');assert.match(flat(s.get('rejection-detail-body')),/staff@example.invalid/);assert.match(flat(s.get('rejection-detail-body')),/000-0000/);
 s.get('rejection-detail-dialog').close();assert.equal(s.get('rejection-detail-body').children.length,0);rows[1].listeners.click();assert.match(flat(s.get('rejection-detail-body')),/second@example.invalid/);assert.doesNotMatch(flat(s.get('rejection-detail-body')),/staff@example.invalid/);
});
test('locking the session closes an open modal and removes its sensitive details',async()=>{
 const s=setup([record]);await s.load();s.get('rejection-list').children[0].listeners.click();s.context.window.AppAuth.uid=null;s.events['app-locked']();assert.equal(s.get('rejection-detail-dialog').open,false);assert.equal(s.get('rejection-detail-body').children.length,0);assert.equal(s.get('rejection-detail-title').textContent,'');assert.equal(s.get('rejection-list').children.length,0);
});
test('clinic text remains text, and the native dialog has a labelled close control',async()=>{
 const name='<img src=x onerror=alert(1)>';const s=setup([{...record,clinicName:name}]);await s.load();const row=s.get('rejection-list').children[0];assert.equal(row.textContent,name);row.listeners.click();assert.equal(s.get('rejection-detail-title').textContent,name);
 const html=fs.readFileSync(require.resolve('../admin/clinic-partners.html'),'utf8');assert.match(html,/<dialog[^>]+id="rejection-detail-dialog"[^>]+aria-labelledby="rejection-detail-title"/);assert.match(html,/<form method="dialog"><button[^>]+aria-label="閉じる"/);
});



test('Other text is shown only for Other and is required when selected',()=>{
 const s=setup([]);const form=vm.runInContext('rejectionForm({uid:"staff",clinicName:"Clinic"},{incomplete:"必須情報が不足している",other:"その他"})',s.context);
 const reason=form.children[0].children[0],otherLabel=form.children[1],other=otherLabel.children[0];assert.equal(reason.required,true);assert.equal(otherLabel.hidden,true);assert.equal(other.disabled,true);reason.value='other';reason.listeners.change();assert.equal(otherLabel.hidden,false);assert.equal(other.required,true);assert.equal(other.disabled,false);other.value='unused';reason.value='incomplete';reason.listeners.change();assert.equal(otherLabel.hidden,true);assert.equal(other.value,'');assert.equal(other.required,false);
});
test('rejection submit sends the selected reason and Other text to the administrator API',async()=>{
 const s=setup([]);const form=vm.runInContext('rejectionForm({uid:"staff",clinicName:"Clinic"},{other:"その他"})',s.context);const reason=form.children[0].children[0],other=form.children[1].children[0];reason.value='other';reason.listeners.change();other.value=' 理由の詳細 ';await form.listeners.submit({preventDefault(){}});const request=s.calls.find(call=>call.options?.method==='PATCH');assert.equal(request.options.body.rejectionReason,'other');assert.equal(request.options.body.rejectionReasonOther,'理由の詳細');
});
