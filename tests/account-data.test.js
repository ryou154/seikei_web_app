const test=require('node:test'); const assert=require('node:assert/strict'); const vm=require('node:vm');const fs=require('node:fs');
function client({consent=true,imageError=false,fetchError=false}={}) {
 const nodes=new Map(),calls=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',checked:consent,dataset:{},addEventListener(){}});return nodes.get(id);};
 class Image { addEventListener(name,fn){this[name]=fn;} set src(value){queueMicrotask(()=>imageError?this.error():this.load());}naturalWidth=100;naturalHeight=100; }
 const context={window:{AppAuth:{uid:'owner',async fetch(path,options){calls.push({path,options});return {ok:!fetchError,json:async()=>fetchError?{error:'保存失敗'}:{}};}},PlanPolicy:{currentPlanType:()=> 'free'}},document:{getElementById:node,createElement:()=>({getContext:()=>({drawImage(){}}),toDataURL:()=> 'compressed'})},Image,Headers,crypto:require('node:crypto').webcrypto,queueMicrotask};
 // Expose the private common request only in the test VM, without changing the public API.
 const source=fs.readFileSync(require.resolve('../account-data'),'utf8').replace('window.AccountData = { init, saveHistory };','window.AccountData = { init, saveHistory, request };');vm.runInNewContext(source,context);context.window.AccountData.init({readSettings:()=>({})});
 return {api:context.window.AccountData,calls,node};
}
test('common request preserves caller headers in objects, Headers and tuple arrays',async()=>{
 for (const headers of [{'X-Custom':'keep','content-type':'application/custom','x-meylon-plan':'annual'},new Headers({'X-Custom':'keep','content-type':'application/custom','x-meylon-plan':'annual'}),[['X-Custom','keep'],['content-type','application/custom'],['x-meylon-plan','annual']]]) {
 const c=client();await c.api.request('/test',{method:'PUT',headers,body:'{}'});const h=c.calls[0].options.headers;assert.equal(h.get('X-Custom'),'keep');assert.equal(h.get('Content-Type'),'application/custom');assert.equal(h.get('X-Meylon-Plan'),'annual'); }
 const c=client();await c.api.request('/test',{body:'{}'});assert.equal(c.calls[0].options.headers.get('Content-Type'),'application/json');
});
test('image preprocessing failure sends no partial history',async()=>{for(const result of [{beforeImage:'x'}, {beforeImage:'x',afterImage:'y'}]){const c=client({imageError:true});await c.api.saveHistory(result);assert.equal(c.calls.length,0);assert.equal(c.node('save-status').dataset.error,'true');assert.equal(c.node('save-button').disabled,false);}});
test('image history is sent as one request and reports server failure without claiming success',async()=>{const c=client();await c.api.saveHistory({beforeImage:'x',afterImage:'y'});assert.equal(c.calls.length,1);assert.equal(c.calls[0].path,'/api/account/history');assert.deepEqual(JSON.parse(c.calls[0].options.body).images,{before:'compressed',after:'compressed'});const failed=client({fetchError:true});await failed.api.saveHistory({beforeImage:'x',afterImage:'y'});assert.equal(failed.node('save-status').textContent,'保存失敗');});
test('image consent disabled keeps text-only saving',async()=>{const c=client({consent:false});await c.api.saveHistory({});assert.equal(c.calls.length,1);assert.equal(JSON.parse(c.calls[0].options.body).images,undefined);});
