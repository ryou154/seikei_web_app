const test=require('node:test'),assert=require('node:assert/strict');
const {priceOptions,contextParts,parseEvidencePage,matchEvidence,enrichExtraction}=require('../clinic-partner-enrichment');
const {importedProfile,mergeImportedProfile}=require('../clinic-partner-import-profile');
const {normalizeProfile}=require('../clinic-partner-profile-schema');
const sourceUrl='https://clinic.example.invalid/face-line/';
const price=text=>priceOptions({displayPrice:text,sourceUrl});
test('regular, monitor, additive and composite prices remain distinct',()=>{
 const options=price('88,000円(税込) 部分モニター価格55,000円(税込) 全顔モニター価格44,000円(税込)');
 assert.deepEqual(options.map(o=>[o.kind,o.amount]),[['regular',88000],['monitor',55000],['monitor',44000]]);
 assert.equal(price('部分モニター価格1,980,000円(税込) 全顔モニター価格1,650,000円(税込)')[0].kind,'monitor');
 assert.equal(price('骨切りの料金+330,000円(税込)')[0].kind,'additional');
 assert.equal(price('550,000円(税込)(注入)+385,000円(税込)(PRP)+脂肪吸引代')[0].amount,935000);
 assert.equal(price('44,000円(税込) モニター価格10% OFF').length,1);
 assert.equal(price('価格55,000円 88,000円').length,0);
 assert.equal(price('55,000円(税込)〜88,000円(税込)')[0].amountMax,88000);
});
test('body part comes from explicit procedure and scoped page context',()=>{
 assert.deepEqual(contextParts({treatment:'脂肪注入',conditions:['脂肪の注入による豊胸'],sourceUrl:'https://clinic.example.invalid/breast/'}),['胸']);
 assert.deepEqual(contextParts({treatment:'咬筋一部切除',conditions:[],sourceUrl}),['輪郭']);
 assert.deepEqual(contextParts({treatment:'SRR目元',conditions:['ULTRAcel'],sourceUrl}),['目元']);
});
test('table and nested-heading risks are extracted without mixing upper and lower jaw or other techniques',()=>{
 const html='<main><h1>顎の骨切り</h1><h2>施術一覧</h2><h3>上顎骨切り術</h3><table><tr><th>リスク</th><td>上唇のしびれ</td></tr></table><h3>下顎骨切り術</h3><table><tr><th>リスク</th><td>下唇のしびれ</td></tr></table></main>';
 const risks=parseEvidencePage(html,sourceUrl).risks;
 assert.equal(risks.length,2);
 const item={treatment:'上顎骨切り※',conditions:[],sourceUrl};
 assert.equal(matchEvidence(item,risks[0]),true);assert.equal(matchEvidence(item,risks[1]),false);
 const nested=parseEvidencePage('<main><h1>ピュアグラフト豊胸</h1><div><h3>副作用・リスクについて</h3></div><ul><li>腫れ</li><li>しこり</li></ul></main>',sourceUrl);
 assert.equal(nested.risks.length,1);assert.match(nested.risks[0].description,/しこり/);
 assert.equal(matchEvidence({treatment:'SRR目元',conditions:['ULTRAcel'],sourceUrl},{contexts:['ウルトラセルQプラス'],description:'腫れ'}),false);
});
test('enrichment links a quoted risk to its own procedure and never follows foreign sites',async()=>{
 const pages={
  [sourceUrl]:'<main><h1>輪郭</h1><h3>顎のヒアルロン酸注射</h3><table><tr><th>リスク</th><td>血流障害</td></tr></table><a href="https://evil.invalid/">顎のヒアルロン酸</a></main>'
 };
 const result=await enrichExtraction({extraction:{pricing:[{treatment:'顎のヒアルロン酸 1本',displayPrice:'88,000円(税込)',conditions:[],sourceUrl}]}},{readPage:async url=>{assert.ok(pages[url]);return {html:pages[url],sourceUrl:url};}});
 assert.equal(result.extraction.treatmentEvidence[0].risk,'血流障害');assert.equal(result.extraction.enrichment.pages.length,1);
});
test('imported price options and sources survive normalization while manual edits survive refresh',()=>{
 const extraction={pricing:[{treatment:'顎のヒアルロン酸',sourceUrl,displayPrice:'88,000円(税込) モニター価格55,000円(税込)',conditions:[]}],treatmentEvidence:[{name:'顎のヒアルロン酸',sourceUrl,parts:['輪郭'],priceOptions:price('88,000円(税込) モニター価格55,000円(税込)'),risk:'血流障害',riskSources:[{sourceUrl,heading:'顎のヒアルロン酸'}]}]};
 const incoming=importedProfile({name:'テスト院',officialImport:{extraction}});
 assert.equal(incoming.treatments[0].price,88000);assert.equal(incoming.treatments[0].priceOptions[1].amount,55000);
 assert.equal(normalizeProfile(incoming).treatments[0].riskSources[0].sourceUrl,sourceUrl);
 const existing=structuredClone(incoming);existing.treatments[0].price=12345;existing.treatments[0].risk='担当者が確認したリスク';
 const merged=mergeImportedProfile(existing,incoming,incoming);
 assert.equal(merged.treatments[0].price,12345);assert.equal(merged.treatments[0].risk,'担当者が確認したリスク');
});

test('additional charges do not become standalone prices even when an old parser supplied amountMin',()=>{
 const pricing={treatment:'顎中抜き 骨切りと同時手術の場合',sourceUrl,displayPrice:'骨切りの料金+330,000円(税込)',amountMin:330000,amountMax:330000,conditions:[]};
 const extraction={pricing:[pricing],treatmentEvidence:[{name:pricing.treatment,sourceUrl,parts:['輪郭'],priceOptions:price(pricing.displayPrice),risk:'腫れ',riskSources:[]}]};
 const incoming=importedProfile({name:'院',officialImport:{extraction}});
 assert.equal(incoming.treatments[0].price,null);
 const legacy=structuredClone(incoming);legacy.treatments[0].price=330000;legacy.treatments[0].priceMax=330000;
 const merged=mergeImportedProfile(legacy,incoming,incoming);
 assert.equal(merged.treatments[0].price,null);assert.match(merged.treatments[0].conditions,/単独の施術総額ではありません/);
});
