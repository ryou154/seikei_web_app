const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('admin plan fields and headings escape stored markup',()=>{
 const source=fs.readFileSync(require.resolve('../admin/plans.js'),'utf8');
 const start=source.indexOf('function escapeHtml('),end=source.indexOf('function renderActiveCounts(');
 const form={innerHTML:''},scope=vm.createContext({form,keys:['free'],labels:{name:'Plan'},plans:{free:{name:'<img src=x onerror=alert(1)>',monthlyPrice:0,simulations:0,directions:1,historyLimit:1,chat:'" onfocus="alert(1)',reset:'&'}}});
 vm.runInContext(source.slice(start,end)+'\nrender()',scope);
 assert.doesNotMatch(form.innerHTML,/<img|value="" onfocus=/);
 assert.match(form.innerHTML,/&lt;img/);
 assert.match(form.innerHTML,/&amp;/);
});
