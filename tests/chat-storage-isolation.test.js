const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('chat history is scoped to the authorized uid and bounded',()=>{
 const source=fs.readFileSync(require.resolve('../chat.js'),'utf8');
 const start=source.indexOf('const chatHistoryKey =');
 const end=source.indexOf('function renderChatHistory()',start);
 const saveStart=source.indexOf('function saveChatHistory()');
 const saveEnd=source.indexOf('historyToggle.addEventListener',saveStart);
 const values=new Map([['meylon-chat-history',JSON.stringify([{id:'legacy',messages:[{role:'user',text:'unknown owner'}]}])]]),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
 const context=vm.createContext({window:{AppAuth:{uid:'alice'}},localStorage:storage,encodeURIComponent,Date,Math,document:{createElement:()=>({append(){}})},content:{querySelector:()=>({prepend(){}})},conversation:[{role:'user',text:'alice private'}],status:{textContent:''}});
 vm.runInContext(source.slice(start,end)+'\n'+source.slice(saveStart,saveEnd).replace('renderChatHistory();',''),context);
 vm.runInContext('saveChatHistory()',context);
 assert.ok(values.has('meylon-chat-history:alice'));
 context.window.AppAuth.uid='bob';
 assert.equal(vm.runInContext('readChatHistory().length',context),0);
 assert.equal(values.has('meylon-chat-history:bob'),false);
 assert.ok(values.has('meylon-chat-history'));
});
test('chat handoff does not put conversation text in the destination URL',()=>{
 const source=fs.readFileSync(require.resolve('../chat.js'),'utf8');
 assert.match(source,/sessionStorage\.setItem\(`\$\{chatSimulationRequestKey\}:\$\{encodeURIComponent\(uid\)\}`/);
 assert.doesNotMatch(source,/app\.html\?chatText=/);
});
