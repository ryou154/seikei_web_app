const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {createPlanAdminHandler}=require('../admin-plan-store');
function salesScreen(data) {
 const nodes=new Map();const element=()=>({textContent:'',dataset:{},innerHTML:'',append(){},after(){},addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],showModal(){},classList:{toggle(){}}});
 for(const id of ['free-count','monthly-count','annual-count','paid-count','monthly-revenue','annual-revenue','topups','sales-note','sales-status','sales-chart','sales-detail-dialog','sales-detail-title','sales-detail-summary','admin-content'])nodes.set(id,element());
 const appended=[];nodes.get('admin-content').append=e=>appended.push(e);
 const context={document:{addEventListener(){},getElementById:id=>nodes.get(id)||null,createElement:element,querySelectorAll:()=>[],querySelector:()=>null},window:{AppAuth:{fetch:async()=>({ok:true,json:async()=>data})},addEventListener(){}},MutationObserver:class {observe(){}},setInterval(){},clearInterval(){},Intl,Date};
 vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../admin/sales.js'),'utf8'),context);
 return {nodes,appended,run:code=>vm.runInContext(code,context)};
}
test('zero sales show 実績なし with zero metrics and no fabricated clinic revenue',async()=>{
 const s=salesScreen({counts:{free:0,trial:0,monthly:0,annual:0},monthlyRevenue:0,annualRevenue:0,topups:0});await s.run('loadSales()');s.run('renderRevenueOverview()');s.run('renderDetail("revenue")');assert.equal(s.nodes.get('sales-status').textContent,'実績なし');assert.equal(s.nodes.get('monthly-count').textContent,0);assert.match(s.nodes.get('monthly-revenue').textContent,/0/);assert.equal(s.nodes.get('sales-detail-summary').textContent,'実績なし');assert.match(s.appended[0].innerHTML,/実績なし/);assert.doesNotMatch(s.appended[0].innerHTML,/300,000|18000|仮画面|DEMO/);
});
test('nonzero real sales are displayed without substitution, including zero contracts',async()=>{
 const s=salesScreen({counts:{free:0,trial:0,monthly:0,annual:0},monthlyRevenue:2500,annualRevenue:0,topups:0,monthly:[{month:'2026-12',contracts:0,revenue:2500}]});await s.run('loadSales()');assert.match(s.nodes.get('monthly-revenue').textContent,/2,500/);assert.equal(s.nodes.get('sales-status').textContent,'集計を読み込みました。');s.run('renderRevenueOverview()');assert.match(s.appended[0].innerHTML,/2,500/);assert.doesNotMatch(s.appended[0].innerHTML,/DEMO|仮売上|￥300,000/);
});
test('sales API preserves actual zero amounts and does not invent missing amounts',async()=>{
 const docs=[{planType:'monthly',status:'active',amount:0},{planType:'annual',status:'active'},{planType:'monthly',status:'active',amount:2200}].map(item=>({data:()=>({...item,paidAt:'2026-01-15T00:00:00Z'})}));
 const handler=createPlanAdminHandler({firestore:{collection:()=>({get:async()=>({docs})})},authenticate:async()=>({uid:'admin'})});let out=await handler({url:'/api/admin/sales?year=2026',method:'GET'});assert.equal(out.data.monthlyRevenue,2200);assert.equal(out.data.annualRevenue,0);assert.equal(out.data.counts.monthly,2);
 docs.length=0;out=await handler({url:'/api/admin/sales',method:'GET'});assert.equal(out.data.monthlyRevenue,0);assert.equal(out.data.annualRevenue,0);
});

test('current plan selections count as contracts but not payments',async()=>{
 const plan={ref:{path:'users/user-a/private/subscription'},data:()=>({plan:{planType:'annual',startedAt:Date.parse('2026-02-01T00:00:00Z')}})};
 const firestore={collectionGroup:()=>({get:async()=>({docs:[plan]})}),collection:()=>({get:async()=>({docs:[]})})};
 const handler=createPlanAdminHandler({firestore,authenticate:async()=>({uid:'admin'})});
 const {data}=await handler({url:'/api/admin/sales?year=2026',method:'GET'});
 assert.equal(data.yearTotals.counts.annual,1);
 assert.equal(data.monthly[1].contracts,1);
 assert.equal(data.totalRevenue,0);
});
