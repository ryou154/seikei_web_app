const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function setup({ok=true,admin=true}={}) {
 const nodes = {'admin-content':{hidden:true},'admin-status':{textContent:'',dataset:{}}};
 const calls=[];const context={document:{body:{style:{},classList:{toggle(){}}},getElementById:id=>nodes[id]||null,querySelectorAll:()=>[]},window:{AppAuth:{uid:'admin',async fetch(path){calls.push(path);return {ok,json:async()=>({admin,email:'admin@example.com',error:ok?undefined:'管理者権限がありません。'})};}},addEventListener(){}}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../admin/admin.js'),'utf8').replace('if (window.AppAuth?.uid) initializeAdmin();',''),context);return {nodes,calls,context,run:()=>vm.runInContext('initializeAdmin()',context)};
}
test('admin dashboard authorizes without calling removed settings API',async()=>{const s=setup();await s.run();assert.deepEqual(s.calls,['/api/admin/session']);assert.equal(s.nodes['admin-content'].hidden,false);assert.match(s.nodes['admin-status'].textContent,/admin@example.com/);assert.equal(s.nodes['admin-status'].dataset.error,'false');});
test('denied admin session keeps administrative content locked',async()=>{const s=setup({ok:false});await s.run();assert.equal(s.nodes['admin-content'].hidden,true);assert.deepEqual(s.calls,['/api/admin/session']);assert.equal(s.nodes['admin-status'].dataset.error,'true');});
test('admin dashboard has no navigation to removed blocked-words page',()=>{const html=fs.readFileSync(require.resolve('../admin/index.html'),'utf8');assert.doesNotMatch(html,/href="blocked-words.html"/);assert.match(html,/clinic-partners.html/);});
