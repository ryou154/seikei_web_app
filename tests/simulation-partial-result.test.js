const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('direction failures leave missing views absent after one retry',async()=>{
 const source=fs.readFileSync(require.resolve('../script.js'),'utf8');
 const start=source.indexOf('async function generateDirectionalAfterImages('),end=source.indexOf('function renderDirectionalAfterViewer(',start);
 let attempts=0;const progress=[];
 const scope=vm.createContext({progress,getSimulationDirections:()=>['front','left45','right45'],createGeminiAfterImage:async(_r,_front,direction)=>{if(direction==='left45'){attempts++;throw Error('failed');}return {image:'right-image'};},console:{error(){}},setTimeout:callback=>{callback();return 1;},Promise});
 vm.runInContext(source.slice(start,end),scope);
 const views=await vm.runInContext('generateDirectionalAfterImages({profile:{imageEngine:"gemini"},canonicalAfterImage:"front-image"},"front-image",(...args)=>progress.push(args))',scope);
 assert.equal(views.front,'front-image');assert.equal(views.right45,'right-image');assert.equal(views.left45,undefined);assert.equal(attempts,2);
 assert.match(source,/一部完了：/);assert.match(source,/生成できなかった方向：/);
});
