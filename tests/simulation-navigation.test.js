const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function setup(){
 const nodes=new Map(),events={},calls=[];
 const node=id=>{
  if(!nodes.has(id)){const classes=new Set(id==='conditions-panel'?['step-hidden']:[]);nodes.set(id,{value:'',textContent:'',innerHTML:'',dataset:{},style:{removeProperty(){}},files:[],width:720,listeners:{},
   addEventListener(key,fn){this.listeners[key]=fn;},removeAttribute(){},replaceChildren(){this.innerHTML='';this.textContent='';},
   classList:{add:(...v)=>v.forEach(k=>classes.add(k)),remove:(...v)=>v.forEach(k=>classes.delete(k)),contains:k=>classes.has(k),toggle(k,value){const next=value??!classes.has(k);if(next)classes.add(k);else classes.delete(k);return next;}},
   querySelectorAll:()=>[],scrollIntoView(){calls.push('scroll:'+id);},focus(){calls.push('focus:'+id);}
  });}return nodes.get(id);
 };
 const indicators=['capture','conditions','result'].map(step=>{const n=node('indicator-'+step);n.dataset.stepIndicator=step;return n;});
 const window={AppAuth:{uid:'test-user'},AccountData:{init(){}},addEventListener:(key,fn)=>events[key]=fn,requestAnimationFrame:fn=>fn(),setTimeout:()=>1};
 class AudioStub { constructor() { this.currentTime=0; } play() { return Promise.resolve(); } pause() {} }
 const context=vm.createContext({window,document:{getElementById:node,querySelector:s=>node(s.slice(1)),querySelectorAll:s=>s==='[data-step-indicator]'?indicators:[],body:node('body')},console,Audio:AudioStub,setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){}});
 vm.runInContext(fs.readFileSync('script.js','utf8'),context);
 return {node,events,context,calls};
}
test('next step requires an image and keeps capture visible when missing',()=>{
 const app=setup();app.node('to-conditions-button').listeners.click();
 assert.equal(app.node('capture-panel').classList.contains('step-hidden'),false);
 assert.equal(app.node('conditions-panel').classList.contains('step-hidden'),true);
 assert.match(app.node('camera-message').textContent,/顔画像/);
 assert.ok(app.calls.includes('focus:face-image'));
});
test('image, conditions, back and simulation execution remain connected',async()=>{
 const app=setup();vm.runInContext('selectedImageData="test-image";',app.context);
 app.node('request-text').value='自然な目元';app.node('gender-select').value='female';
 app.node('to-conditions-button').listeners.click();
 assert.equal(app.node('conditions-panel').classList.contains('step-hidden'),false);
 assert.equal(app.node('capture-panel').classList.contains('step-hidden'),true);
 assert.equal(app.node('indicator-conditions').classList.contains('is-active'),true);
 app.node('back-to-capture-button').listeners.click();
 assert.equal(app.node('capture-panel').classList.contains('step-hidden'),false);
 assert.equal(vm.runInContext('selectedImageData',app.context),'test-image');
 assert.equal(app.node('request-text').value,'自然な目元');
 app.node('to-conditions-button').listeners.click();
 let planReady=false;
 app.context.window.PlanPolicy={
  initialize:async()=>{planReady=true;},
  currentPlanType:()=>planReady?'annual':'free',
  getPlanPolicy:()=>({simulationLimit:365,directions:['front','left45','right45','left90','right90','up','down']}),
  getUsage:()=>({simulations:0}),
  canConsumeSimulation:()=>true,
  consumeSimulation:()=>true
 };
 app.context.renderCalls=[];
 vm.runInContext('createSimulationResult=(text,planType)=>({text,planType});renderResult=async result=>{renderCalls.push(result);};',app.context);
 await app.node('simulate-button').listeners.click();
 assert.deepEqual({...app.context.renderCalls[0]},{text:'自然な目元',planType:'annual'});
 assert.equal(app.node('indicator-result').classList.contains('is-active'),true);
 assert.equal(app.node('simulate-button').disabled,false);
});
test('locking the app returns the wizard to capture and clears the selected image',()=>{
 const app=setup();vm.runInContext('selectedImageData="test-image";',app.context);
 app.node('to-conditions-button').listeners.click();app.events['app-locked']();
 assert.equal(app.node('conditions-panel').classList.contains('step-hidden'),true);
 assert.equal(app.node('capture-panel').classList.contains('step-hidden'),false);
 assert.equal(vm.runInContext('selectedImageData',app.context),'');
});
test('direction access follows the current plan, not the scan view count',()=>{
 const app=setup();
 app.context.window.PlanPolicy={currentPlanType:()=>"free",getPlanPolicy:()=>({directions:["front"]})};
 const scan={completed:true,viewCount:7,views:Object.fromEntries(["front","left45","right45","left90","right90","up","down"].map(key=>[key,{}]))};
 assert.deepEqual(Array.from(vm.runInContext(`getResultDirections({faceAnalysis:{scan:${JSON.stringify(scan)}}})`,app.context)),["front"]);
 app.context.window.PlanPolicy={currentPlanType:()=>"trial",getPlanPolicy:()=>({directions:["front","left45","right45","left90","right90","up","down"]})};
 assert.equal(vm.runInContext(`getResultDirections({faceAnalysis:{scan:${JSON.stringify(scan)}}}).length`,app.context),7);
 app.context.window.PlanPolicy={currentPlanType:()=>"annual",getPlanPolicy:()=>({directions:["front","left45","right45","left90","right90","up","down"]})};
 assert.equal(vm.runInContext('getResultDirections({faceAnalysis:{scan:{completed:false,views:{front:{}}}}}).length',app.context),7);
});
test('downgrading removes directions unlocked by a previous result plan',()=>{
 const app=setup();
 app.context.window.PlanPolicy={
  currentPlanType:()=>"free",
  getPlanPolicy:type=>({directions:type==="annual"?["front","left45","right45","left90","right90","up","down"]:["front"]})
 };
 const result={planType:"annual",faceAnalysis:{scan:{completed:false,views:{front:{}}}}};
 assert.deepEqual(Array.from(vm.runInContext(`getResultDirections(${JSON.stringify(result)})`,app.context)),["front"]);
});
test('upgrading after a result was created unlocks its scanned direction buttons',()=>{
 const app=setup();
 app.context.window.PlanPolicy={
  currentPlanType:()=>"annual",
  getPlanPolicy:type=>({directions:type==="annual"?["front","left45","right45","left90","right90","up","down"]:["front"]})
 };
 const result={planType:"free",faceAnalysis:{scan:{completed:true,views:Object.fromEntries(["front","left45","right45","left90","right90","up","down"].map(key=>[key,{}]))}}};
 assert.equal(vm.runInContext(`getResultDirections(${JSON.stringify(result)}).length`,app.context),7);
});
test('on-demand direction generation sends only the selected scan view and keeps the front After as canonical input',async()=>{
 const app=setup();
 app.context.directionCalls=[];
 vm.runInContext(`createGeminiAfterImage=async(result,source,direction)=>{directionCalls.push({views:Object.keys(result.faceAnalysis.scan.views),source,direction});return {image:'after-'+direction};}`,app.context);
 const result={faceAnalysis:{scan:{views:{front:{imageData:'scan-front'},left45:{imageData:'scan-left'},right45:{imageData:'scan-right'}}}}};
 const generated=await vm.runInContext('createDirectionalAfterImage',app.context)(result,'canonical-front-after','left45');
 assert.equal(generated.image,'after-left45');
 assert.deepEqual(JSON.parse(JSON.stringify(app.context.directionCalls[0])),{views:['front','left45'],source:'canonical-front-after',direction:'left45'});
});
