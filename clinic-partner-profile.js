export function mountProfile({ profile, officialImport, save, navigate, refreshOfficialImport }) {
  const byId = (id) => document.getElementById(id);
  const sampleImage = "";
  const importPanel = byId("official-import-panel");
  function renderImport() { if (importPanel) {
    importPanel.hidden = !officialImport;
    byId("official-import-list").replaceChildren();
    byId("official-import-status").textContent = "";
    if (officialImport) {
      const labels = {pending:"取得待ち", completed:"取得済み・内容を確認してください", partial:"一部取得済み", failed:"取得できませんでした。手動で登録してください。"};
      byId("official-import-status").textContent = labels[officialImport.status] || "要確認";
      const extraction = officialImport.extraction || {};
      const prices = extraction.pricing || [];
      const records = [...prices, ...(extraction.treatments || []).filter(t => !prices.some(p => p.treatment === t.name))];
      for (const item of records) {
        const card = document.createElement("article"); card.className = "record";
        const info = document.createElement("div");
        const heading = document.createElement("h4"); heading.textContent = item.treatment || item.name;
        const price = document.createElement("p"); price.textContent = item.displayPrice || "料金は公式サイトで確認してください";
        const conditions = document.createElement("p"); conditions.textContent = [...(item.conditions || []), ...(item.scope === "group" ? ["グループ共通情報：この院での適用は要確認"] : [])].join("・");
        info.append(heading, price, conditions);
        try {
          const url = new URL(item.sourceUrl);
          if (url.protocol === "https:") {
            const link = document.createElement("a"); link.href = url.href; link.textContent = "取得元の公式ページ"; link.target = "_blank"; link.rel = "noopener noreferrer";
            info.append(link);
          }
        } catch {}
        card.append(info); byId("official-import-list").append(card);
      }
    }
  } }
  renderImport();
  let state = structuredClone(profile),
    editing,
    toastTimer,
    dialogVersion = 0,
    confirmAction;
  const setTab = navigate;
  const parts = ["二重", "目元", "鼻", "輪郭", "肌", "胸", "体"];
  const treatmentSuggestions = {
    二重: ["二重埋没法", "二重切開法", "二重修正術"],
    目元: ["目頭切開", "目尻切開", "眼瞼下垂手術", "目の下のクマ取り"],
    鼻: ["鼻尖形成", "小鼻縮小", "隆鼻術"],
    輪郭: ["糸リフト", "あご形成", "エラボトックス"],
    肌: ["シミ取り", "医療レーザー", "ピーリング", "ダーマペン"],
    胸: ["豊胸", "乳房縮小", "乳頭縮小"],
    体: ["脂肪吸引", "医療脱毛", "脂肪溶解注射"],
  };
  const money = (value) => value == null ? '料金を登録してください' : Number(value).toLocaleString("ja-JP") + "円";
  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function action(text, handler, extra = "") {
    const el = node("button", text, "text-button " + extra);
    el.type = "button";
    el.addEventListener("click", handler);
    return el;
  }
  function sourceLink(title, url) {
    const a = node("a", title + " ↗", "official-source-link");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  function badge(text) {
    return node("span", text, "soft-badge");
  }
  function notify(message) {
    byId("toast").textContent = message;
    byId("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (byId("toast").hidden = true), 5000);
  }
  function log(title) {
    state.activity.unshift({
      title,
      time:
        new Date().toLocaleTimeString("ja-JP", {
          hour: "2-digit",
          minute: "2-digit",
        }) + " · 下書き",
    });
    state.activity = state.activity.slice(0, 5);
  }
  let saving = Promise.resolve();
  byId('refresh-official-import')?.addEventListener('click',async event=>{
    if(!refreshOfficialImport)return;
    const button=event.currentTarget;button.disabled=true;
    try {
      await saving;
      const result=await refreshOfficialImport();
      officialImport=result.officialImport;state=structuredClone(result.profile);
      renderImport();render();notify('公式情報を取得し、不足項目を下書きに補いました。取得元と内容を確認してください。');
    } catch(error) {notify(error.message);}
    finally {button.disabled=false;}
  });
  function changed(message) {
    state.dirty = true;
    state.pending = false;
    log(message);
    const snapshot = structuredClone(state);
    render();
    saving = saving
      .catch(() => {})
      .then(async () => {
        try {
          const saved = await save(snapshot);
          state.autoPublication = saved.autoPublication;
          state.publicationStatus = saved.publicationStatus;
          render();
          notify(message);
        } catch (e) {
          notify(e.message);
        }
      });
    return saving;
  }
  function recordActions(type, item) {
    const group = node("div", null, "record-actions");
    group.append(
      action("編集する", () => openEditor(type, item.id)),
      action("削除", () => confirmDelete(type, item.id), "delete"),
    );
    return group;
  }
  function treatmentRecord(t, preview = false) {
    const el = node("article", null, "record"),
      info = node("div");
    info.append(
      badge(t.part),
      node("h3", t.name),
      node("p", t.conditions),
      node(
        "p",
        `ダウンタイム目安：${t.days == null ? "個別確認（日数は未転記）" : t.days + "日以内（個人差あり）"}`,
      ),
    );
    if (preview) info.append(node("p", t.risk));
    if(!preview)info.append(node('p',t.risk?'リスク：'+t.risk:'リスクの掲載内容を確認・入力してください。'));
    if(t.priceOptions?.length&&t.priceOptions.every(o=>o.kind==='additional'))info.append(node('p','追加料金の項目です。単独の施術料金としては登録できません。'));
    el.append(info, node("strong", t.priceMax>t.price?money(t.price)+'〜'+money(t.priceMax):money(t.price), "price"));
    if(t.priceSourceUrl)info.append(sourceLink('公式の施術・料金情報',t.priceSourceUrl));
    for(const source of t.riskSources || [])info.append(sourceLink('リスクの掲載元',source.sourceUrl));
    if (!preview) el.append(recordActions("treatments", t));
    return el;
  }
  function doctorCard(d, preview = false) {
    const el = node("article", null, "doctor-card"),
      header = node("div", null, "doctor-header"),
      name = node("div");
    name.append(node("small", d.title), node("h3", d.name));
    header.append(node("span", "医", "doctor-avatar"), name);
    el.append(
      header,
      node("small", "資格"),
      node("p", d.qualifications || "未登録"),
      node("small", "得意な施術"),
      node("p", d.specialties || "未登録"),
      node("small", "経歴"),
      node("p", d.career || "未登録"),
    );
    if (d.sourceUrl) el.append(sourceLink("公式の医師紹介", d.sourceUrl));
    if (!preview) el.append(recordActions("doctors", d));
    return el;
  }
  function caseCard(c, preview = false) {
    const el = node("article", null, "case-card"),
      images = node("div", null, "case-images");
    for (const [key, label] of [
      ["before", "BEFORE"],
      ["after", "AFTER"],
    ]) {
      const fig = node("figure"),
        img = node("img");
      img.src = c[key];
      img.alt = `${c.name}：${label}${c[key] === sampleImage ? "（配置確認用イラスト）" : ""}`;
      fig.append(img, node("figcaption", label));
      images.append(fig);
    }
    const body = node("div", null, "case-body");
    body.append(badge(c.part), node("h3", c.name), node("p", c.description));
    if (!preview) body.append(recordActions("cases", c));
    el.append(images, body);
    return el;
  }
  function render() {
    byId("real-clinic-name").textContent = state.basic.name;
    byId("real-clinic-address").textContent = [
      state.basic.prefecture,
      state.basic.address,
    ]
      .filter(Boolean)
      .join(" · ");
    const status = byId("publication-status");
    status.textContent = state.autoPublication ? (state.publicationStatus === 'published' ? 'クリニック検索に掲載中' : '未掲載：基本情報・施術情報を登録してください') : state.pending
      ? "更新申請済み"
      : state.dirty
        ? "未申請の変更あり"
        : "保存済みの下書き";
    status.classList.toggle("pending", state.dirty || state.pending);
    byId("submit-button").disabled = state.pending;
    byId("submit-button").hidden = state.autoPublication === true;
    byId("treatment-count").textContent = state.treatments.length;
    byId("case-count").textContent = state.cases.length;
    const steps = [
      [
        "basic",
        "基本情報を登録",
        "診療時間・アクセス・クリニック紹介",
        Boolean(state.basic.name && state.basic.address && state.basic.phone && state.basic.hours),
      ],
      [
        "treatments",
        "施術・料金を登録",
        "希望部位・料金条件・ダウンタイム",
        state.treatments.length > 0 && state.treatments.every(t=>t.name && parts.includes(t.part) && Number.isSafeInteger(t.price) && t.price>=0 && t.conditions && t.risk),
      ],
      [
        "doctors",
        "所属医師を紹介（任意）",
        "医師の経歴・資格・得意な施術",
        state.doctors.length > 0,
      ],
      [
        "cases",
        "症例写真を追加（任意）",
        "術前・術後の写真と施術説明",
        state.cases.length > 0,
      ],
    ];
    const complete = steps.slice(0,2).filter((s) => s[3]).length * 50;
    byId("completion-value").textContent = complete;
    byId("completion-bar").style.width = complete + "%";
    byId("checklist").replaceChildren(
      ...steps.map(([tab, title, description, done]) => {
        const el = node("button", null, "check-item");
        el.type = "button";
        const text = node("span");
        text.append(node("b", title), node("small", description));
        el.append(
          node("span", done ? "✓" : "＋", "check-icon"),
          text,
          node("span", "›", "check-arrow"),
        );
        el.addEventListener("click", () => setTab(tab));
        return el;
      }),
    );
    byId("activity-list").replaceChildren(
      ...state.activity.map((item) => {
        const el = node("li", item.title);
        el.append(node("small", item.time));
        return el;
      }),
    );
    for (const [key, value] of Object.entries(state.basic))
      byId("basic-form").elements.namedItem(key).value = value;
    for (const [type, renderer, id] of [
      ["treatments", treatmentRecord, "treatment-list"],
      ["doctors", doctorCard, "doctor-list"],
      ["cases", caseCard, "case-list"],
    ])
      byId(id).replaceChildren(
        ...(state[type].length
          ? state[type].map((item) => renderer(item))
          : [
              node(
                "p",
                "まだ登録がありません。「追加」から登録できます。",
                "empty",
              ),
            ]),
      );
  }
  byId("basic-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    for (const key of ["name", "address", "hours"])
      if (!data[key].trim()) {
        notify("必須項目を入力してください。");
        return;
      }
    if (data.website && !/^https:\/\//i.test(data.website)) {
      notify("公式サイトはhttps://で入力してください。");
      return;
    }
    state.basic = data;
    changed("基本情報を保存しました");
  });
  const configs = {
    treatments: [
      ["name", "施術名", "text", true],
      ["part", "部位", "select", true],
      ["price", "料金（税込・円）", "number", true],
      ["priceMax", "料金上限（料金に幅がある場合のみ・円）", "number", false],
      ["days", "ダウンタイム目安の上限（日・不明なら空欄）", "number", false],
      ["conditions", "料金条件・別途費用", "textarea", true],
      ["risk", "主なリスク・副作用", "textarea", true],
    ],
    doctors: [
      ["name", "医師名", "text", true],
      ["title", "役職", "text", true],
      ["qualifications", "資格", "textarea", false],
      ["specialties", "得意な施術", "text", false],
      ["career", "経歴", "textarea", false],
    ],
    cases: [
      ["name", "症例タイトル", "text", true],
      ["part", "部位", "select", true],
      ["description", "施術説明・費用・リスク・撮影時期", "textarea", true],
      ["before", "Before写真URL", "url", true],
      ["after", "After写真URL", "url", true],
    ],
  };
  function openEditor(type, id) {
    editing = { type, id };
    dialogVersion++;
    const item = state[type].find((x) => x.id === id) || {};
    byId("editor-title").textContent =
      { treatments: "施術", doctors: "医師", cases: "症例" }[type] +
      (id ? "を編集" : "を追加");
    byId("editor-error").textContent = "";
    byId("editor-fields").replaceChildren(
      ...configs[type].map(([key, title, kind, required]) => {
        const label = node("label", title + (required ? " *" : ""), "wide");
        let input;
        if (kind === "select") {
          input = node("select");
          parts.forEach((part) => {
            const option = node("option", part);
            option.value = part;
            input.append(option);
          });
        } else if (kind === "textarea") {
          input = node("textarea");
          input.rows = 3;
          input.maxLength = 1500;
        } else {
          input = node("input");
          input.type = kind;
          if (kind === "number") {
            input.min = "0";
            input.max = key === "days" ? "365" : "1000000000";
            input.step = "1";
          } else if (kind === "file") {
            input.accept = "image/jpeg,image/png,image/webp";
          } else input.maxLength = 200;
        }
        input.name = key;
        input.required = required && !(kind === "file" && item[key]);
        if (kind !== "file")
          input.value = item[key] ?? (kind === "select" ? "二重" : "");
        label.append(input);
        if (kind === "file")
          label.append(
            node(
              "small",
              id
                ? "変更する場合のみ選択。JPEG・PNG・WebP、1枚5MB以内。"
                : "JPEG・PNG・WebP、1枚5MB以内。画像はこの画面内のみで扱います。",
            ),
          );
        return label;
      }),
    );
    if (type === "treatments") {
      const fields = byId("editor-fields");
      const partInput = fields.querySelector('[name="part"]');
      const nameInput = fields.querySelector('[name="name"]');
      const picker = node("fieldset", null, "wide treatment-picker");
      picker.append(node("legend", "1. 施術部位を選択"));
      const partButtons = node("div", null, "treatment-choice-list");
      const suggestions = node("div", null, "treatment-choice-list");
      function refreshChoices() {
        for (const button of partButtons.children)
          button.setAttribute("aria-pressed", String(button.textContent === partInput.value));
        suggestions.replaceChildren(...(treatmentSuggestions[partInput.value] || []).map(name => {
          const button = action(name, () => { nameInput.value = name; nameInput.focus(); });
          return button;
        }));
      }
      for (const part of parts) {
        const button = action(part, () => { partInput.value = part; refreshChoices(); });
        partButtons.append(button);
      }
      partInput.addEventListener("change", refreshChoices);
      picker.append(partButtons, node("p", "2. 施術名の候補を選択（自由入力・変更もできます）"), suggestions,
        node("small", "実際に提供している施術を選び、料金・条件・リスクを入力してください。"));
      fields.prepend(picker);
      refreshChoices();
      if(item.priceOptions?.length) {
        const label=node('label','公式料金の候補（通常・モニター・追加料金）','wide');
        const select=node('select');select.name='officialPriceOption';select.setAttribute('aria-label','公式料金の候補');
        const placeholder=node('option','選択すると料金と条件へ反映します');placeholder.value='';select.append(placeholder);
        item.priceOptions.forEach((option,index)=>{
          const choice=node('option',`${option.label}：${money(option.amount)}${option.amountMax>option.amount?'〜'+money(option.amountMax):''}`);
          choice.value=String(index);choice.disabled=option.kind==='additional';select.append(choice);
        });
        select.addEventListener('change',()=>{
          if(select.value==='')return;const option=item.priceOptions[Number(select.value)];
          if(!option||option.kind==='additional')return;
          fields.querySelector('[name="price"]').value=option.amount;
          fields.querySelector('[name="priceMax"]').value=option.amountMax>option.amount?option.amountMax:'';
          fields.querySelector('[name="conditions"]').value=[item.conditions,`選択料金：${option.label}・${option.conditions}`].filter(Boolean).join('\n').slice(0,1500);
        });
        for(const field of ['price','priceMax'])fields.querySelector(`[name="${field}"]`).addEventListener('input',()=>{select.value='';});
        label.append(select,node('small','モニター条件・追加費用・この院での適用を確認してください。追加料金だけを施術総額として選ぶことはできません。'));
        fields.append(label);
      }
    }
    byId("editor-dialog").showModal();
  }
  for (const [id, type] of [
    ["add-treatment", "treatments"],
    ["add-doctor", "doctors"],
    ["add-case", "cases"],
  ])
    byId(id).addEventListener("click", () => openEditor(type));
  byId("editor-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const version = dialogVersion,
      { type, id } = editing,
      old = state[type].find((x) => x.id === id);
    const item = { ...old, id: id || "record-" + crypto.randomUUID() };
    const save = form.querySelector("button[type=submit]");
    save.disabled = true;
    try {
      for (const [key, , kind, required] of configs[type]) {
        const input = form.elements.namedItem(key);
        if (kind === "number") {
          item[key] =
            ["days","priceMax"].includes(key) && input.value === "" ? null : Number(input.value);
          if (
            item[key] !== null &&
            (!Number.isSafeInteger(item[key]) ||
              item[key] < 0 ||
              item[key] > Number(input.max))
          )
            throw Error("料金・日数は指定範囲内の整数で入力してください。");
        } else {
          item[key] = input.value.trim();
          if (required && !item[key])
            throw Error("必須項目を入力してください。");
        }
      }
      if(type==='treatments'&&old) {
        if(item.name!==old.name) {delete item.priceOptions;delete item.priceSourceUrl;delete item.riskSources;}
        else {
          if(item.risk!==old.risk)delete item.riskSources;
          if(item.price!==old.price||item.priceMax!==old.priceMax) {
            const selection=form.elements.namedItem('officialPriceOption');
            const candidate=selection&&selection.value!==''?old.priceOptions?.[Number(selection.value)]:null;
            if(candidate&&item.price===candidate.amount&&(item.priceMax ?? item.price)===candidate.amountMax)item.priceSourceUrl=candidate.sourceUrl;
            else delete item.priceSourceUrl;
          }
        }
      }
      if (version !== dialogVersion || !byId("editor-dialog").open) return;
      if (id) state[type] = state[type].map((x) => (x.id === id ? item : x));
      else state[type].push(item);
      byId("editor-dialog").close();
      changed(
        { treatments: "施術・料金", doctors: "医師情報", cases: "症例写真" }[
          type
        ] + "を保存しました",
      );
    } catch (error) {
      if (version === dialogVersion)
        byId("editor-error").textContent = error.message;
    } finally {
      save.disabled = false;
    }
  });
  function ask(title, message, label, handler) {
    byId("confirm-title").textContent = title;
    byId("confirm-message").textContent = message;
    byId("confirm-action").textContent = label;
    confirmAction = handler;
    byId("confirm-dialog").showModal();
  }
  function confirmDelete(type, id) {
    ask(
      "登録情報を削除しますか？",
      "所属クリニックの下書きから削除します。公開中のクリニック情報は変更されません。",
      "削除する",
      () => {
        state[type] = state[type].filter((x) => x.id !== id);
        changed("登録情報を削除しました");
      },
    );
  }
  byId("confirm-action").addEventListener("click", () => {
    byId("confirm-dialog").close();
    confirmAction?.();
  });
  byId("submit-button").addEventListener("click", () =>
    ask(
      "更新を申請しますか？",
      "下書きを更新申請済みとして保存します。自動で公開はされません。",
      "申請する",
      async () => {
        state.pending = true;
        state.dirty = false;
        log("更新申請");
        render();
        try {
          await saving;
          await save(structuredClone(state));
          notify("更新申請を保存しました。");
        } catch (e) {
          state.pending = false;
          render();
          notify(e.message);
        }
      },
    ),
  );
  byId("preview-button").addEventListener("click", () => {
    const content = byId("preview-content"),
      description = node("p", state.basic.description, "preview-description"),
      dl = node("dl", null, "preview-dl");
    for (const [title, key] of [
      ["住所", "address"],
      ["診療時間", "hours"],
      ["休診日", "closed"],
      ["電話番号", "phone"],
      ["公式サイト", "website"],
    ])
      dl.append(node("dt", title), node("dd", state.basic[key] || "未登録"));
    content.replaceChildren(
      badge("掲載イメージ・未公開"),
      node("h2", state.basic.name),
      description,
      dl,
    );
    for (const [title, items, renderer] of [
      ["施術・料金", state.treatments, treatmentRecord],
      ["医師情報", state.doctors, doctorCard],
      ["症例写真", state.cases, caseCard],
    ]) {
      const section = node("section", null, "preview-section");
      section.append(node("h3", title));
      items.forEach((item) => section.append(renderer(item, true)));
      if (!items.length) section.append(node("p", "未登録", "muted"));
      content.append(section);
    }
    byId("preview-dialog").showModal();
  });
  document
    .querySelectorAll("[data-close]")
    .forEach((button) =>
      button.addEventListener("click", () => button.closest("dialog").close()),
    );
  byId("editor-dialog").addEventListener("close", () => {
    dialogVersion++;
  });
  render();
}
