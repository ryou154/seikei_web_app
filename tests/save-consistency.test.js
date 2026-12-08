const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { readJson } = require('../json-body');
const { createAccountHandler } = require('../account-store');
const { createImageService } = require('../image-store');
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
function req(body) {
  const r = Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
  r.headers = { 'content-type': 'application/json' }; r.method = 'PUT'; r.url = '/api/account/history'; return r;
}
const payload = () => ({ id: 'history-222222222222', requestText:'', category:'test', profile: { gender:'female',style:'natural',eye:'double',nose:'high',face:'vline',mouth:'natural',forehead:'none',strength:50,imageEngine:'gemini',region:'東京',budget:'medium',downtime:'standard',clinicPriority:'match',priority:'natural',custom:{style:"",eye:"",nose:"",face:"",mouth:"",forehead:""} }, result:{analysis:'test'}, images:{before:PNG,after:PNG} });
function fixture(failure) {
  const objects = new Map(); let entries = [{id:'history-000000000000', result:{images:{before:false,after:false}}}];
  const store = {
    plan: async()=>null, history:async()=>entries,
    async updateHistory(uid,id,patch) { if(failure==="commit")throw Error("commit failed");const entry=entries.find(e=>e.id===id);if(!entry)return null;Object.assign(entry,patch);return entry; },
    async saveHistory(uid, entry) {
      if (failure==='commit') throw Error('commit failed');
      if (!entries.some(e=>e.id===entry.id)) entries=[entry];
      if (failure==='lost-response') throw Error('lost commit response');
      return entries;
    }
  };
  const service = createImageService({historyStore:store,getBucket:()=>({file:path=>({
    async save(body) {objects.set(path,body);if(failure==='upload' && path.endsWith('/after'))throw Error('upload failed after writing');},
    async delete() {objects.delete(path);}, async download(){return [objects.get(path)];}, async getMetadata(){return [{contentType:'image/png'}];}
  })}),authenticate:async()=>({uid:'owner'})});
  const handler = createAccountHandler({authenticate:async()=>({uid:'owner'}),getStore:()=>store,saveWithImages:service.saveWithImages,deleteImages:service.deleteHistories});
  return {handler, service, objects, entries:()=>entries,setFailure:value=>{failure=value;}};
}
test('JSON reader rejects malformed and non-object input safely', async()=>{
 for (const input of ['{','null','[]','"text"','']) await assert.rejects(readJson(req(input)),{status:400});
 assert.deepEqual(await readJson(req({ok:true})),{ok:true});
});
test('JSON size is measured in bytes across chunks and remaining data is drained',async()=>{
 const r=Readable.from([Buffer.from('{"a":"'),Buffer.from('ああ'),Buffer.from('"}'),Buffer.alloc(40)]);r.headers={'content-type':'application/json'};
 await assert.rejects(readJson(r,{maxBytes:12}),{status:413});
 await assert.rejects(readJson(req('x'.repeat(32769))),{status:413});
});
test('partial image upload leaves no new history and preserves previous entries',async()=>{
 const f=fixture('upload'); const out=await f.handler(req(payload()));assert.equal(out.status,503);assert.equal(f.entries().length,1);assert.equal(f.entries()[0].id,'history-000000000000');assert.equal(f.objects.size,0);
});
test('history commit failure cleans up staged images and preserves old history',async()=>{
 const f=fixture('commit');assert.equal((await f.handler(req(payload()))).status,503);assert.equal(f.objects.size,0);assert.equal(f.entries()[0].id,'history-000000000000');
});
test('lost commit response never deletes committed images',async()=>{
 const f=fixture('lost-response');assert.equal((await f.handler(req(payload()))).status,503);assert.equal(f.objects.size,2);assert.equal(f.entries()[0].result.images.after,true);
});
test('combined image save, authenticated read, idempotent retry and deletion work',async()=>{
 const f=fixture();let out=await f.handler(req(payload()));assert.equal(out.status,200);assert.equal(f.objects.size,2);assert.equal(out.data.entries[0].result.images.after,true);
 out=await f.handler(req(payload()));assert.equal(out.status,200);assert.equal(f.objects.size,2);
 const r=req({});r.method='GET';r.url='/api/account/history/history-222222222222/images/after';out=await f.service.handle(r);assert.equal(out.status,200);assert.ok(Buffer.isBuffer(out.body));
 await f.service.deleteHistories('owner',f.entries());assert.equal(f.objects.size,0);
});
test('missing and invalid images reject before any history or image is saved',async()=>{
 for (const images of [{before:PNG},{before:PNG,after:'invalid'},null]) { const f=fixture();const p=payload();p.images=images;assert.equal((await f.handler(req(p))).status,400);assert.equal(f.objects.size,0);assert.equal(f.entries()[0].id,'history-000000000000'); }
});
test('text-only history remains supported',async()=>{const f=fixture(),p=payload();delete p.images;assert.equal((await f.handler(req(p))).status,200);assert.equal(f.objects.size,0);assert.equal(f.entries()[0].result.images.after,false);});
test('account endpoints reject malformed and oversized bodies with safe responses',async()=>{const f=fixture();assert.equal((await f.handler(req('{'))).status,400);assert.equal((await f.handler(req('x'.repeat(14*1024*1024+1)))).status,413);assert.equal((await f.handler(req(payload()))).status,200);});


test('HTTP JSON input failures respond safely and the server handles the next valid request',async()=>{
 const http=require('node:http');
 const server=http.createServer(async(request,response)=>{try{const input=await readJson(request,{maxBytes:32});response.writeHead(200,{'content-type':'application/json'});response.end(JSON.stringify(input));}catch(error){response.writeHead(error.status||500,{'content-type':'application/json'});response.end(JSON.stringify({error:error.message}));}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try {const url='http://127.0.0.1:'+server.address().port;
 for(const [body,status] of [['{',400],['null',400],['[]',400],['x'.repeat(33),413],['{"ok":true}',200]]) {const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body});assert.equal(response.status,status);await response.json();}
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('failed image replacement preserves previously committed photos',async()=>{
 const f=fixture();assert.equal((await f.handler(req(payload()))).status,200);const paths=[...f.objects.keys()];f.setFailure('upload');const r=req({before:PNG,after:PNG});r.url='/api/account/history/history-222222222222/images';assert.equal((await f.service.handle(r)).status,503);assert.deepEqual([...f.objects.keys()],paths);const get=req({});get.method='GET';get.url=r.url+'/after';const out=await f.service.handle(get);assert.equal(out.status,200);assert.ok(Buffer.isBuffer(out.body));
});
