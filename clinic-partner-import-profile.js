const {defaultProfile}=require('./clinic-partner-profile-schema');
const {partsFromTreatmentName}=require('./treatment-parts');
const clean=(value,max=1500)=>typeof value==='string'?value.trim().slice(0,max):'';
const strings=value=>Array.isArray(value)?value.filter(v=>typeof v==='string'):typeof value==='string'?[value]:[];
function importedProfile(clinic) {
  const profile=defaultProfile(clinic), extraction=clinic.officialImport?.extraction;
  if (!extraction) return profile;
  profile.basic.hours=strings(extraction.openingHours).join(' / ').slice(0,300);
  const treatments=(extraction.treatments || []).map(t=>typeof t==='string'?{name:t}:t);
  const rows=[...(extraction.pricing || []), ...treatments.filter(t=>!(extraction.pricing || []).some(p=>p.treatment===t.name))];
  profile.treatments=rows.filter(t=>clean(t.treatment || t.name)).slice(0,100).map((t,i)=>{
    const name=clean(t.treatment || t.name), detail=treatments.find(d=>d.name===name);
    const evidence=(extraction.treatmentEvidence || []).find(e=>e.name===name&&e.sourceUrl===t.sourceUrl);
    const options=evidence?.priceOptions || [];
    const additionalOnly=options.length>0&&options.every(o=>o.kind==='additional');
    const selected=options.find(o=>o.kind==='regular') || options.find(o=>o.kind==='monitor');
    const risk=evidence?.risk || (extraction.downtimeAndRisks || []).filter(r=>r.treatment===name).map(r=>r.description).filter(Boolean).join('。');
    const amount=additionalOnly?null:selected?.amount ?? t.amountMin ?? t.price;
    return {id:'import-'+i,name,part:(evidence?.parts?.length?evidence.parts:detail?.parts?.length?detail.parts:partsFromTreatmentName(name))[0] || '',
      price:Number.isSafeInteger(amount) && amount>=0 && amount<=1000000000?amount:null,
      priceMax:additionalOnly?null:selected?.amountMax ?? t.amountMax ?? null,
      priceOptions:options,priceSourceUrl:t.sourceUrl || '',riskSources:evidence?.riskSources || [],
      days:null, conditions:clean([...strings(t.conditions),...strings(t.additionalCosts),
        ...(t.scope==='group'?['グループ共通情報：この院での適用条件を確認してください']:[]),
        ...(selected?[`選択料金：${selected.label}・${selected.conditions}`]:[]),
        ...(additionalOnly?['追加料金の項目：他の施術料金に加算。単独の施術総額ではありません。']:[]),
        ...(t.displayPrice?['公式掲載料金：'+t.displayPrice]:[])].join('・')),
      risk:clean(risk)};
  });
  profile.doctors=(extraction.doctors || []).filter(d=>clean(d.name)).slice(0,100).map((d,i)=>({
    id:'doctor-import-'+i,name:clean(d.name),title:clean(d.title),qualifications:clean(strings(d.qualifications).join('・')),
    specialties:clean(strings(d.specialties).join('・')),career:clean(strings(d.career).join('\n')),
    ...(typeof d.sourceUrl==='string' && /^https:\/\//.test(d.sourceUrl)?{sourceUrl:d.sourceUrl}:{})
  }));
  return profile;
}
function mergeImportedProfile(existing,incoming,previous) {
  const result=structuredClone(existing);
  if(!result.basic.hours)result.basic.hours=incoming.basic.hours;
  const used=new Set();
  result.treatments=result.treatments.map(item=>{
    const old=previous?.treatments.find(t=>t.id===item.id&&t.name===item.name);
    const source=item.priceSourceUrl || old?.priceSourceUrl;
    const candidate=incoming.treatments.find(t=>t.name===item.name&&(!source||t.priceSourceUrl===source));
    if(!candidate)return item;
    used.add(candidate.id);
    const clearImportedAddon=/^import-/.test(item.id)&&item.priceSourceUrl&&candidate.priceOptions.length>0&&candidate.priceOptions.every(o=>o.kind==='additional')&&candidate.priceOptions.some(o=>o.amount===item.price);
    return {...item,part:item.part || candidate.part,
      price:clearImportedAddon?null:item.price ?? candidate.price,priceMax:clearImportedAddon?null:item.price==null?candidate.priceMax:item.priceMax ?? null,
      conditions:clearImportedAddon||item.price==null&&candidate.price!=null?candidate.conditions:item.conditions || candidate.conditions,
      risk:item.risk || candidate.risk,priceOptions:candidate.priceOptions,
      priceSourceUrl:item.priceSourceUrl || (item.price==null || old&&item.price===old.price?candidate.priceSourceUrl:''),
      riskSources:item.risk?item.riskSources || []:candidate.riskSources};
  });
  for(const candidate of incoming.treatments)if(!used.has(candidate.id)&&!result.treatments.some(t=>t.name===candidate.name&&(!t.priceSourceUrl||t.priceSourceUrl===candidate.priceSourceUrl))) {
    result.treatments.push({...candidate,id:'import-new-'+require('node:crypto').randomUUID()});
  }
  result.treatments=result.treatments.slice(0,100);
  return result;
}
module.exports={importedProfile,mergeImportedProfile};
