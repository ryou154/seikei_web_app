import "../auth-core.js";
import { $, el, button, api } from "../clinic-partner-shared.js";
let version = 0;
let rejectionMailConfigured = false;
const message = (t) => ($("approval-status").textContent = t);
function closeRejectionDetails() {
  const dialog = $("rejection-detail-dialog");
  if (dialog?.open) dialog.close();
  $("rejection-detail-body").replaceChildren();
  $("rejection-detail-title").textContent = "";
}
function openRejectionDetails(application) {
  if (!window.AppAuth?.uid) return;
  const dateLabel=value=>{const date=new Date(value);return Number.isFinite(date.getTime()) ? date.toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"}) : "記録なし";};
  const details=el("dl",null,"rejection-detail-fields");
  for (const [label,value] of [
    ["状態","却下済み"], ["通知メール",rejectionMailStatus(application.emailNotification?.status)], ["送信元",application.emailNotification?.from], ["却下理由",application.rejectionReasonLabel], ...(application.rejectionReasonOther ? [["その他の理由",application.rejectionReasonOther]] : []), ["担当者",application.name], ["メールアドレス",application.email],
    ["電話番号",application.phone], ["郵便番号",application.postalCode], ["住所",application.address],
    ["公式サイト",application.noWebsite ? "ホームページなし" : application.officialUrl], ["申請日時",dateLabel(application.appliedAt)],
    ["却下日時",dateLabel(application.rejectedAt)], ["却下した管理者",application.reviewedByEmail || application.reviewedBy],
  ]) details.append(el("dt",label),el("dd",value || "記録なし"));
  $("rejection-detail-title").textContent=application.clinicName;
  $("rejection-detail-body").replaceChildren(details);
  if(application.emailNotification?.text){
    const preview=el("details");preview.append(el("summary","通知メールの本文を確認"),el("pre",application.emailNotification.text,"rejection-mail-preview"));
    $("rejection-detail-body").append(preview);
  }
  if(rejectionMailConfigured && application.emailNotification && application.emailNotification.status !== "sent"){
    const send=button("却下理由のメールを送信・再送",async()=>{
      const token=version;send.disabled=true;
      try{
        const result=await api("/api/admin/clinic-partners/rejections/"+encodeURIComponent(application.id)+"/email",{method:"POST"});
        if(token!==version)return;
        await load();message("却下理由の通知メール："+rejectionMailStatus(result.status));
      }catch(e){message(e.message);}finally{send.disabled=false;}
    });
    $("rejection-detail-body").append(send);
  }
  $("rejection-detail-dialog").showModal();
}
$("rejection-detail-dialog").addEventListener("close",()=>{
  $("rejection-detail-body").replaceChildren();
  $("rejection-detail-title").textContent="";
});
function rejectionMailStatus(status){
  return ({sent:"送信済み",failed:"送信失敗",sending:"送信処理中",pending:"送信待ち",not_configured:"未送信（送信設定待ち）"})[status] || "未送信";
}
function rejectionForm(application,reasons) {
  const form=el("form",null,"rejection-review-form"), label=el("label","却下理由"), reason=el("select");
  reason.name="rejectionReason";reason.required=true;
  const placeholder=el("option","却下理由を選択してください");placeholder.value="";reason.append(placeholder);
  for(const [code,text] of Object.entries(reasons)){const option=el("option",text);option.value=code;reason.append(option);}
  label.append(reason);
  const otherLabel=el("label","その他の理由"), other=el("textarea");
  other.name="rejectionReasonOther";other.maxLength=1000;other.rows=4;other.placeholder="却下した理由を具体的に入力してください（1000文字以内）";
  otherLabel.hidden=true;other.disabled=true;otherLabel.append(other);
  reason.addEventListener("change",()=>{
    const selected=reason.value === "other";
    otherLabel.hidden=!selected;other.disabled=!selected;other.required=selected;
    if(!selected)other.value="";
  });
  const submit=el("button","理由を選択して却下","button secondary");submit.type="submit";
  form.append(label,otherLabel,submit);
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!form.reportValidity() || submit.disabled)return;
    if(!confirm(application.clinicName+"の利用申請を却下しますか？"))return;
    submit.disabled=true;
    try {
      const result=await api("/api/admin/clinic-partners/"+encodeURIComponent(application.uid),{method:"PATCH",body:{status:"rejected",confirmed:true,rejectionReason:reason.value,rejectionReasonOther:reason.value === "other" ? other.value.trim() : ""}});
      await load();message("申請を却下し、理由を履歴に保存しました。通知メール："+rejectionMailStatus(result.rejectionEmail?.status));
    } catch(e){message(e.message);}finally{submit.disabled=false;}
  });
  return form;
}
async function load() {
  closeRejectionDetails();
  const token = ++version;
  try {
    const result = await api("/api/admin/clinic-partners");
    if (token !== version) return;
    rejectionMailConfigured=result.rejectionMailConfigured === true;
    $("auth-status").textContent = "管理者としてログインしています。";
    $("approval-count").textContent = "承認待ち：" + result.applications.length + "件";
    $("approval-list").replaceChildren(
      ...(result.applications.length
        ? result.applications.map((application) => {
            const card = el("section", null, "card user-history-card");
            card.append(
              el("h2", application.clinicName),
              el("p", "承認待ち", "booking-status"),
              el("p", `${application.name} ／ ${application.email}`),
              el("p", application.phone),
              el("p", (application.postalCode ? "〒"+application.postalCode+" " : "") + (application.address || "住所：未登録")),
              el("p", application.noWebsite ? "ホームページなし" : application.officialUrl),
              el("p", "担当者UID：" + application.uid, "muted"),
            );
            const appliedAt = new Date(application.appliedAt);
            if (Number.isFinite(appliedAt.getTime())) card.append(el("p", "申請日時：" + appliedAt.toLocaleString("ja-JP", {timeZone:"Asia/Tokyo"}), "muted"));
            const form = el("form"),
              check = el("input"),
              confirmation = el("label", "申請者の所属・本人と、クリニックの公式連絡先を照合しました。");
            check.type = "checkbox";
            check.required = true;
            confirmation.prepend(check);
            const approve = el(
              "button",
              "新しいクリニックとして承認",
              "button primary",
            );
            approve.type = "submit";
            form.append(confirmation, approve);
            form.addEventListener("submit", async (event) => {
              event.preventDefault();
              approve.disabled = true;
              try {
                const reviewed = await api("/api/admin/clinic-partners/" + application.uid, {
                  method: "PATCH",
                  body: {
                    status: "approved",
                    confirmed: check.checked,
                  },
                });
                await load();
                message(
                  reviewed.loginInvitation?.status === "smtp_accepted"
                      ? "承認し、ログイン案内メールはSMTPサーバーに受理されました。受信箱への到達は未確認です。"
                    : "承認しました。案内メールは未送信です。下の一覧から再送してください。",
                );
              } catch (e) {
                message(e.message);
              } finally {
                approve.disabled = false;
              }
            });
            card.append(form, rejectionForm(application,result.rejectionReasons || {}));
            return card;
          })
        : [el("p", "承認待ちの申請はありません。", "empty")]),
    );
    $("invitation-list").replaceChildren(...((result.approvedApplications || []).length ? result.approvedApplications.map(application => {
      const card = el("section", null, "card user-history-card");
      const status = application.loginInvitation?.status;
        const mailStatus = ({sent:"Firebase送信依頼受付済み（配送未確認）",smtp_accepted:"SMTPサーバー受理済み（受信箱への到達は未確認）",sending:"送信処理中",failed:"送信失敗"})[status] || "送信記録なし";
      card.append(el("h2",application.clinicName), el("p","承認済み / " + mailStatus));
      const details = el("details");
      details.append(el("summary","申請・クリニック情報を確認"));
      const fields = el("dl",null,"rejection-detail-fields");
      const dateLabel = value => {
        const date = new Date(value);
        return value && Number.isFinite(date.getTime()) ? date.toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"}) : "記録なし";
      };
      for (const [label,value] of [
        ["担当者",application.name], ["メールアドレス",application.email], ["電話番号",application.phone],
        ["郵便番号",application.postalCode], ["住所",application.address],
        ["公式サイト",application.noWebsite ? "ホームページなし" : application.officialUrl],
        ["クリニックID",application.clinicId], ["担当者UID",application.uid],
        ["申請日時",dateLabel(application.appliedAt)], ["承認日時",dateLabel(application.reviewedAt)],
        ["案内メール送信処理日時",dateLabel(application.loginInvitation?.sentAt)],
      ]) fields.append(el("dt",label),el("dd",value || "記録なし"));
      details.append(fields);card.append(details);
      const retry = button("ログイン案内メールを再送", async()=>{
        if (!confirm("登録済みのメールアドレスにログイン案内を再送しますか？")) return;
        retry.disabled = true;
        try {
          const response = await api("/api/admin/clinic-partners/"+encodeURIComponent(application.uid)+"/login-invitation",{method:"POST"});
          await load();
          message(response.loginInvitation?.status === "smtp_accepted" ? "SMTPサーバーに受理されました。受信箱への到達は未確認です。" : response.loginInvitation?.status === "sending" ? "メール送信処理中です。しばらく待って再読み込みしてください。" : "送信できませんでした。時間をおいて再送してください。");
        } catch(e) { message(e.message); } finally {retry.disabled=false;}
      });
      card.append(retry);return card;
    }) : [el("p","承認済みクリニックはありません。","empty")]));
    $("rejection-list").replaceChildren(...(result.rejections?.length
      ? result.rejections.map(application=>button(application.clinicName,()=>openRejectionDetails(application),"rejection-name-button"))
      : [el("p","却下した申請はありません。","empty")]));
  } catch (e) {
    message(e.message);
    $("approval-count").textContent = "";
    $("approval-list").replaceChildren();
    $("invitation-list").replaceChildren();
    $("rejection-list").replaceChildren();
  }
}
$("reload-applications").addEventListener("click", () => void load());
$("revoke-partner-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const uid = event.currentTarget.elements.uid.value.trim();
  if (!confirm("この担当者のクリニック管理権限を解除しますか？")) return;
  try {
    await api("/api/admin/clinic-partners/" + encodeURIComponent(uid), {
      method: "PATCH",
      body: { status: "revoked", confirmed: true },
    });
    message("担当者の管理権限を解除しました。");
  } catch (e) {
    message(e.message);
  }
});
window.addEventListener("app-authorized", () => void load());
window.addEventListener("app-locked", () => {
  version++;
  rejectionMailConfigured=false;
  closeRejectionDetails();
  $("approval-list").replaceChildren();
  $("invitation-list").replaceChildren();
  $("rejection-list").replaceChildren();
  $("approval-count").textContent = "";
});
if (window.AppAuth?.uid) void load();
