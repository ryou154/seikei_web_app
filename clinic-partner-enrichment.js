const {load}=require('cheerio');
const {partsFromTreatmentName}=require('./treatment-parts');
const {sameOriginLink,numericPrice}=require('./clinic-html-sync');
const clean=v=>String(v || '').normalize('NFKC').replace(/\s+/g,' ').trim();
const canonical=v=>clean(v).replace(/(?:\d+本|両胸|片胸|部分モニター|全顔モニター|モニター|価格|料金|税込|税別|詳細を見る|について|による|の|注射|整形|手術|施術|※)/g,'').replace(/[\s\p{P}\p{S}]/gu,'');
function families(value) {
  const text=clean(value), out=[];
  if(/ヒアルロン酸/.test(text))out.push('hyaluronic');
  if(/脂肪(?:の)?注入|脂肪の注入/.test(text))out.push('fat-injection');
  if(/HIFU|ハイフ|ウルトラセル|ULTRAcel|リニアファーム/i.test(text))out.push('hifu');
  if(/咬筋.*切除/.test(text))out.push('muscle-excision');
  if(/顎.*骨|骨.*顎|中抜き|オトガイ/.test(text))out.push('jaw-bone');
  if(/エラ.*(?:骨|削)|骨.*エラ/.test(text))out.push('jaw-angle');
  if(/頬骨/.test(text))out.push('cheek-bone');
  if(/脂肪吸引/.test(text))out.push('liposuction');
  if(/ハイブリッド豊胸/.test(text))out.push('hybrid');
  if(/ピュアグラフト/.test(text))out.push('puregraft');
  if(/コンデンスリッチ/.test(text))out.push('condensed-fat');
  if(/乳房縮小/.test(text))out.push('breast-reduction');
  if(/乳房吊り上げ/.test(text))out.push('breast-lift');
  if(/シリコン|バッグ/.test(text))out.push('implant');
  return out;
}
function priceOptions(item) {
  const text=clean(item.displayPrice), money=/(?:[¥￥]\s*\d[\d,]*(?:万[\d,]*)?|\d[\d,]*(?:万[\d,]*)?\s*円)/g;
  const markers=[...text.matchAll(/(?:部分|全顔|全額|院内)?モニター(?:価格|料金)?|通常(?:価格|料金)|一般(?:価格|料金)/g)];
  const starts=[...(markers[0]?.index===0?[]:[{index:0,label:'通常料金'}]),...markers.map(m=>({index:m.index,label:m[0]}))].filter((m,i,a)=>i===a.findIndex(n=>n.index===m.index));
  const result=[];
  for(let i=0;i<starts.length;i++) {
    const segment=text.slice(starts[i].index,starts[i+1]?.index), matches=[...segment.matchAll(money)];
    if(!matches.length)continue;
    const addition=/の料金\s*\+|料金に?\s*追加|追加料金/.test(segment.slice(0,matches[0].index));
    const numbers=matches.map(m=>numericPrice(m[0]));
    if(numbers.some(n=>n==null))continue;
    const range=matches.length===2 && /^[\s(税込)（税込）]*[~〜～－–-]/.test(segment.slice(matches[0].index+matches[0][0].length,matches[1].index));
    // Multiple amounts are summed only when explicitly joined by '+'; other ambiguity stays textual.
    const sum=matches.length>1 && !range && matches.slice(1).every((m,j)=>/\+/.test(segment.slice(matches[j].index+matches[j][0].length,m.index)));
    if(matches.length>1 && !range && !sum)continue;
    if(!/税込/.test(segment) && !/すべて税込|全て税込/.test((item.conditions || []).join(' ')))continue;
    const amount=range?numbers[0]:sum?numbers.reduce((a,b)=>a+b,0):numbers[0];
    if(!Number.isSafeInteger(amount)||amount<0||amount>1000000000)continue;
    const amountMax=range?numbers[1]:amount;
    if(amountMax<amount || amountMax>1000000000)continue;
    result.push({label:addition?'追加料金（施術料金に加算）':starts[i].label,kind:addition?'additional':/モニター/.test(starts[i].label)?'monitor':'regular',amount,amountMax,
      conditions:segment.slice(0,500),sourceUrl:item.sourceUrl});
  }
  return result.slice(0,12);
}
function contextParts(item) {
  const direct=partsFromTreatmentName(item.treatment || item.name);
  if(direct.length)return direct;
  const scoped=partsFromTreatmentName((item.conditions || []).join(' '));
  if(scoped.length)return scoped;
  const path=new URL(item.sourceUrl).pathname;
  if(/^\/face-line(?:\/|$)/.test(path))return ['輪郭'];
  if(/^\/breast(?:\/|$)/.test(path))return ['胸'];
  return [];
}
function parseEvidencePage(html,sourceUrl) {
  const $=load(html);
  const discovered=$('a[href]').map((_,a)=>({url:sameOriginLink($(a).attr('href'),sourceUrl),label:clean($(a).text() || $(a).find('img').attr('alt'))})).get();
  $('script,style,nav,header,footer,noscript').remove();
  const root=$('main').length?$('main'):$('body');let headings=[];const risks=[],links=[];
  const pageTitle=clean(root.find('h1').first().text());
  const documentTitle=clean($('title').text()).slice(0,200);
  function headingText(e) {
    let current=$(e);
    for(let depth=0;depth<3;depth++) {
      const value=clean(current.nextUntil('h1,h2,h3,h4,h5,h6,section,div:has(> h2),div:has(> h3),div:has(> h4)').slice(0,5).text());
      if(value)return value;
      current=current.parent();if(current.is('body,main,section'))break;
    }
    return '';
  }
  function append(title,description) {
    description=clean(description);if(!description||description.length>4000)return;
    if(!/腫|むくみ|痛|内出血|しびれ|感染|血|凹凸|左右差|しこり|石灰化|赤み|火傷|熱傷|拘縮|アレルギー|壊死|感覚|傷|炎症|合併症/.test(description))return;
    const contexts=[documentTitle,pageTitle,...headings.map(h=>h.text)].filter(Boolean);
    risks.push({title,description:description.slice(0,1500),contexts,sourceUrl});
  }
  root.find('h1,h2,h3,h4,h5,h6,tr,dt').each((_,e)=>{
    const tag=e.tagName, title=clean($(e).text());
    if(/^h[1-6]$/.test(tag)) {
      const level=Number(tag[1]);headings=headings.filter(h=>h.level<level);headings.push({level,text:title});
      if(/リスク|副作用/.test(title)&&title.length<100)append(title,headingText(e));
    } else if(tag==='tr'&&/^(?:主な)?(?:リスク|副作用)(?:について|・副作用|など)?$/.test(clean($(e).children('th,td').first().text()))) {
      const cells=$(e).children('td').toArray();
      const value=cells.at(-1);
      append('リスク・副作用',$(value).find('li').length?$(value).find('li').map((_,li)=>clean($(li).text())).get().join('・'):$(value).text());
    } else if(tag==='dt'&&/リスク|副作用/.test(title)&&title.length<50)append(title,$(e).next('dd').text());
  });
  // Some official pages quote procedure-specific precautions under an explicit
  // bracketed procedure name. Keep that narrower scope visible to the reviewer.
  root.find('p,td:not(:has(p)),dd:not(:has(p))').each((_,e)=>{
    for(const match of clean($(e).text()).matchAll(/【([^】]{2,50})】([^【]{1,1800})/g)) {
      if(!families(match[1]).length||!/腫|痛|内出血|しびれ|感染|凹凸|しこり/.test(match[2]))continue;
      risks.push({title:'公式掲載の施術別注意事項（参考情報）',description:('公式掲載の注意事項（参考情報）：'+match[2]).slice(0,1500),contexts:[match[1]],sourceUrl});
    }
  });
  for(const {url,label} of discovered)if(url&&label&&label.length<150&&!/症例|ブログ|コラム|予約/.test(label)&&!/\/column\//.test(new URL(url).pathname))links.push({url,label});
  return {risks,links};
}
function matchEvidence(item,risk) {
  const name=canonical(item.treatment), context=(item.conditions || []).join(' '), contexts=risk.contexts.filter(t=>!/^リスク|^副作用/.test(t)), leaf=contexts.at(-1)||'';
  const region=/おでこ|額|顎|あご|頬|エラ/.exec(context)?.[0];
  if(region && /ヒアルロン酸|脂肪注入/.test(item.treatment) && !clean(contexts.join(' ')).includes(region))return false;
  const precise=contexts.some(c=>canonical(c)===name || name.length>=5 && canonical(c).includes(name));
  const named=families(item.treatment);
  const contextual=canonical(item.treatment).length<=3?families(context):[];
  const a=named.length?named:contextual.length?contextual:canonical(item.treatment).length<=3 && /^\/liposuction(?:\/|$)/.test(new URL(item.sourceUrl).pathname)?['liposuction']:[];
  const method=[...contexts].reverse().find(c=>families(c).length) || leaf;
  const b=families(method);
  if(a.includes('jaw-bone')) {
    const specific=['上顎','下顎','オトガイ','中抜'].filter(t=>method.includes(t));
    if(specific.length&&!specific.some(t=>item.treatment.includes(t)||t==='上顎'&&item.treatment.includes('上下顎')||t==='下顎'&&item.treatment.includes('上下顎')))return false;
  }
  // Never use a whole category's risks for all procedures on that category page.
  return precise || a.some(f=>b.includes(f));
}
async function enrichExtraction(result,{readPage,maxPages=14}={}) {
  const extraction=result.extraction, prices=extraction.pricing || [], pages=new Map(), errors=[];
  const targets=[...new Set(prices.map(p=>p.sourceUrl).filter(Boolean))];
  async function read(url) {
    if(pages.has(url)||pages.size>=maxPages)return;
    pages.set(url,null);
    try {const page=await readPage(url,{parse:false});pages.set(url,parseEvidencePage(page.html,page.sourceUrl || url));}
    catch {errors.push({url,error:'施術詳細ページから補足情報を取得できませんでした。'});}
  }
  for(const url of targets)await read(url);
  const links=[...pages.values()].filter(Boolean).flatMap(p=>p.links);
  const scored=new Map();
  for(const link of links) {
    const score=prices.filter(p=>canonical(link.label).includes(canonical(p.treatment)) && canonical(p.treatment).length>=4 || families(p.treatment).some(f=>families(link.label).includes(f))).length;
    if(score>0&&score>(scored.get(link.url)?.score || 0))scored.set(link.url,{...link,score});
  }
  const selected=[...scored.values()].sort((a,b)=>b.score-a.score);
  for(const link of selected)await read(link.url);
  extraction.treatmentEvidence=prices.map(item=>{
    const found=[];
    for(const [url,page] of pages) {
      if(!page)continue;
      const direct=url===item.sourceUrl;
      const linked=(pages.get(item.sourceUrl)?.links || []).some(l=>l.url===url && (canonical(l.label).includes(canonical(item.treatment)) && canonical(item.treatment).length>=4 || families(item.treatment).some(f=>families(l.label).includes(f))));
      for(const risk of page.risks) {
        const exact=risk.contexts.some(c=>canonical(c)===canonical(item.treatment));
        if((direct||linked||exact)&&matchEvidence(item,risk))found.push(risk);
      }
    }
    const unique=[...new Map(found.map(r=>[r.description,r])).values()];
    return {name:item.treatment,sourceUrl:item.sourceUrl,parts:contextParts(item),priceOptions:priceOptions(item),
      risk:unique.map(r=>r.description).join('。').slice(0,1500),riskSources:unique.slice(0,6).map(r=>({sourceUrl:r.sourceUrl,heading:r.contexts.join(' > ').slice(0,300)}))};
  });
  extraction.enrichment={version:1,pages:[...pages.keys()],errors,checkedAt:new Date().toISOString()};
  return result;
}
module.exports={priceOptions,contextParts,parseEvidencePage,matchEvidence,enrichExtraction};
