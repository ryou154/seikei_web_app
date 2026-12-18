const { PREFECTURES } = require('./account-store');
const PARTS = new Set(['二重', '目元', '鼻', '輪郭', '肌', '胸', '体']);
function publicationData(profile, at) {
  const b = profile.basic;
  const prefecture = b.prefecture || PREFECTURES.find(p => b.address.startsWith(p));
  if (!b.name || !prefecture || !PREFECTURES.includes(prefecture) || !b.address || !b.phone || !b.hours ||
      !profile.treatments.length || profile.treatments.some(t =>
        !t.name || !PARTS.has(t.part) || !Number.isSafeInteger(t.price) || t.price < 0 || !t.conditions || !t.risk)) return null;
  const provenance = {informationProvider:'clinic_partner', verifiedAt:at};
  return {
    name: b.name, prefecture, address: b.address, phone: b.phone,
    city: b.address.replace(new RegExp('^' + prefecture), '').match(/^(.+?[市区町村])/)?.[1] || '',
    officialUrl: b.website, noWebsite: !b.website,
    openingHours: [b.hours, b.closed ? '休診日：' + b.closed : ''].filter(Boolean),
    treatments: profile.treatments.map(t => t.name),
    doctors: profile.doctors.map(d=>({name:d.name,title:d.title,qualifications:d.qualifications?[d.qualifications]:[],specialties:d.specialties?[d.specialties]:[],sourceUrl:d.sourceUrl || ''})),
    treatmentDetails: profile.treatments.map(t => ({...provenance, name:t.name, parts:[t.part], downtimeMaxDays:t.days})),
    tags: [...new Set(profile.treatments.map(t => t.part))],
    pricing: profile.treatments.map(t => ({...provenance, treatment:t.name, displayPrice:t.price.toLocaleString('ja-JP')+(t.priceMax>t.price?'〜'+t.priceMax.toLocaleString('ja-JP'):'')+'円',
      amountMin:t.price, amountMax:t.priceMax ?? t.price, conditions:[t.conditions], scope:'clinic',sourceUrl:t.priceSourceUrl || ''})),
    downtimeAndRisks: profile.treatments.map(t => ({treatment:t.name, title:'リスク・ダウンタイム',
      description:[t.risk, t.days == null ? '' : 'ダウンタイム目安：'+t.days+'日以内'].filter(Boolean).join('。'), scope:'clinic'})),
    publicationStatus:'published', verificationStatus:'needs_review', updatedAt:at,
    informationProvider:'clinic_partner',
  };
}
module.exports = { publicationData };
