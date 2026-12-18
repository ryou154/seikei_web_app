const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(request) {
 const nodes=new Map(),events={};
 function element(){return {children:[],hidden:false,disabled:false,textContent:'',append(...items){this.children.push(...items);},replaceChildren(...items){this.children=[...items];},addEventListener(){}};}
 const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 const context={document:{getElementById:get,createElement:element},window:{AppAuth:{uid:'user-a'},addEventListener:(name,fn)=>events[name]=fn},request};
 vm.createContext(context);
 const source=fs.readFileSync(require.resolve('../mypage.js'),'utf8');
 vm.runInContext(source.slice(0,source.indexOf('function renderPlanStatus()')).replace(/^import .* from "\.\/profile-avatar\.js";\r?\n/m,''),context);
 return {context,get,events,load:reset=>vm.runInContext('loadClinicBookings('+Boolean(reset)+')',context)};
}
test('mypage shows reservation date, time and current status, and loads older bookings using cursor',async()=>{
 const paths=[];
 const f=fixture(async path=>{paths.push(path);return {bookings:[{clinicName:'院',date:'2026-12-18',time:'11:00',serviceName:'相談',status:paths.length===1?'requested':'confirmed'}],nextCursor:paths.length===1?'older':null};});
 await f.load(true);
 let text=f.get('clinic-mail-list').children.flatMap(c=>c.children.map(p=>p.textContent)).join(' ');
 assert.match(text,/2026-12-18 11:00/);assert.match(text,/確認待ち/);assert.equal(f.get('more-clinic-bookings').hidden,false);
 await f.load(false);
 assert.equal(paths[1],'/api/reservations?cursor=older');assert.equal(f.get('more-clinic-bookings').hidden,true);
});
test('account changes and logout discard late private reservation responses',async()=>{
 let finish;const f=fixture(()=>new Promise(resolve=>finish=resolve));
 const loading=f.load(true);
 f.context.window.AppAuth.uid='user-b';
 f.events['app-locked']();
 finish({bookings:[{clinicName:'private'}]});await loading;
 assert.equal(f.get('clinic-mail-list').children.length,0);
});
