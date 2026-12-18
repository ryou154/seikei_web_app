const basicKeys = [
  "name",
  "prefecture",
  "address",
  "phone",
  "hours",
  "closed",
  "website",
  "description",
];
function str(v, max = 1500) {
  if (typeof v !== "string" || v.length > max)
    throw Object.assign(Error("入力文字数・形式を確認してください。"), {
      status: 400,
    });
  return v.trim();
}
function url(v) {
  const value = str(v, 1000);
  if (!value) return "";
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password) throw Error();
    return u.href;
  } catch {
    throw Object.assign(
      Error("画像・公式サイトはhttps URLで入力してください。"),
      { status: 400 },
    );
  }
}
function num(v, max) {
  if (!Number.isSafeInteger(v) || v < 0 || v > max)
    throw Object.assign(Error("料金・日数を確認してください。"), {
      status: 400,
    });
  return v;
}
function defaultProfile(c) {
  return {
    basic: {
      name: c.name || "",
      prefecture: c.prefecture || "",
      address: c.address || "",
      phone: c.phone || "",
      hours: "",
      closed: "",
      website: c.officialUrl || "",
      description: "",
    },
    treatments: [],
    doctors: [],
    cases: [],
    activity: [],
    dirty: false,
    pending: false,
  };
}
function normalizeProfile(body) {
  if (!body || typeof body !== "object" || !body.basic)
    throw Object.assign(Error("基本情報を確認してください。"), { status: 400 });
  const result = {
    basic: {},
    dirty: body.dirty === true,
    pending: body.pending === true,
    activity: [],
  };
  for (const key of basicKeys)
    result.basic[key] =
      key === "website"
        ? url(body.basic[key] || "")
        : str(body.basic[key] || "", key === "description" ? 1500 : 300);
  if (!result.basic.name)
    throw Object.assign(Error("クリニック名を入力してください。"), {
      status: 400,
    });
  const fields = {
    treatments: ["id", "name", "part", "conditions", "risk"],
    doctors: ["id", "name", "title", "qualifications", "specialties", "career"],
    cases: ["id", "name", "part", "description"],
  };
  for (const [type, keys] of Object.entries(fields)) {
    if (!Array.isArray(body[type]) || body[type].length > 100)
      throw Object.assign(Error("登録件数は各100件以内です。"), {
        status: 400,
      });
    result[type] = body[type].map((item) => {
      if (!item || typeof item !== "object")
        throw Object.assign(Error("登録内容を確認してください。"), {
          status: 400,
        });
      const record = {};
      for (const key of keys) record[key] = str(item[key] || "");
      if (!record.id || !record.name)
        throw Object.assign(Error("名称を入力してください。"), { status: 400 });
      if (type === "treatments") {
        record.price = item.price == null ? null : num(item.price, 1000000000);
        record.priceMax=item.priceMax==null?null:num(item.priceMax,1000000000);
        if(record.price!=null&&record.priceMax!=null&&record.priceMax<record.price) throw Object.assign(Error('料金上限は料金以上にしてください。'),{status:400});
        if(item.priceSourceUrl)record.priceSourceUrl=url(item.priceSourceUrl);
        if(item.priceOptions) {
          if(!Array.isArray(item.priceOptions)||item.priceOptions.length>12)throw Object.assign(Error('料金候補を確認してください。'),{status:400});
          record.priceOptions=item.priceOptions.map(o=>{
            if(!['regular','monitor','additional'].includes(o.kind))throw Object.assign(Error('料金候補の種類を確認してください。'),{status:400});
            return {label:str(o.label,200),kind:o.kind,amount:num(o.amount,1000000000),amountMax:num(o.amountMax ?? o.amount,1000000000),conditions:str(o.conditions || '',500),sourceUrl:url(o.sourceUrl || '')};
          });
          if(record.priceOptions.some(o=>o.amountMax<o.amount))throw Object.assign(Error('料金候補の範囲を確認してください。'),{status:400});
        }
        if(item.riskSources) {
          if(!Array.isArray(item.riskSources)||item.riskSources.length>6)throw Object.assign(Error('リスクの情報源を確認してください。'),{status:400});
          record.riskSources=item.riskSources.map(s=>({sourceUrl:url(s.sourceUrl),heading:str(s.heading || '',300)}));
        }
        record.days = item.days == null ? null : num(item.days, 365);
      }
      if (type === "cases") {
        record.before = url(item.before);
        record.after = url(item.after);
        if (!record.before || !record.after)
          throw Object.assign(Error("症例画像のURLを入力してください。"), {
            status: 400,
          });
      }
      if (type === "doctors" && item.sourceUrl)
        record.sourceUrl = url(item.sourceUrl);
      return record;
    });
  }
  if (Array.isArray(body.activity))
    result.activity = body.activity
      .slice(0, 5)
      .map((a) => ({ title: str(a.title, 200), time: str(a.time, 100) }));
  return result;
}
module.exports = { defaultProfile, normalizeProfile };
