import "../auth-core.js";
import { $, el, button, api } from "../clinic-partner-shared.js";
let version = 0;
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
    ["状態","却下済み"], ["担当者",application.name], ["メールアドレス",application.email],
    ["電話番号",application.phone], ["郵便番号",application.postalCode], ["住所",application.address],
    ["公式サイト",application.officialUrl], ["申請日時",dateLabel(application.appliedAt)],
    ["却下日時",dateLabel(application.rejectedAt)], ["却下した管理者",application.reviewedByEmail || application.reviewedBy],
  ]) details.append(el("dt",label),el("dd",value || "記録なし"));
  $("rejection-detail-title").textContent=application.clinicName;
  $("rejection-detail-body").replaceChildren(details);
  $("rejection-detail-dialog").showModal();
}
$("rejection-detail-dialog").addEventListener("close",()=>{
  $("rejection-detail-body").replaceChildren();
  $("rejection-detail-title").textContent="";
});
async function load() {
  closeRejectionDetails();
  const token = ++version;
  try {
    const result = await api("/api/admin/clinic-partners");
    if (token !== version) return;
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
              el("p", application.officialUrl),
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
                  reviewed.loginInvitation?.status === "sent"
                    ? "承認し、登録メールアドレスへのログイン案内メールの送信を受け付けました。"
                    : "承認しました。案内メールは未送信です。下の一覧から再送してください。",
                );
              } catch (e) {
                message(e.message);
              } finally {
                approve.disabled = false;
              }
            });
            card.append(
              form,
              button("申請を却下", async () => {
                if (!confirm("この利用申請を却下しますか？")) return;
                try {
                  await api("/api/admin/clinic-partners/" + application.uid, {
                    method: "PATCH",
                    body: { status: "rejected", confirmed: true },
                  });
                  await load();
                } catch (e) {
                  message(e.message);
                }
              }),
            );
            return card;
          })
        : [el("p", "承認待ちの申請はありません。", "empty")]),
    );
    $("invitation-list").replaceChildren(...(result.invitationApplications || []).map(application => {
      const card = el("section", null, "card user-history-card");
      const status = application.loginInvitation?.status;
      card.append(el("h2",application.clinicName), el("p",application.email), el("p", status === "sending" ? "承認済み・メール送信中（処理が中断された場合は2分後に再送できます）" : "承認済み・案内メール未送信"));
      const retry = button("ログイン案内メールを再送", async()=>{
        retry.disabled = true;
        try {
          const response = await api("/api/admin/clinic-partners/"+encodeURIComponent(application.uid)+"/login-invitation",{method:"POST"});
          await load();
          message(response.loginInvitation?.status === "sent" ? "ログイン案内メールの送信を受け付けました。" : response.loginInvitation?.status === "sending" ? "メール送信処理中です。しばらく待って再読み込みしてください。" : "送信できませんでした。時間をおいて再送してください。");
        } catch(e) { message(e.message); } finally {retry.disabled=false;}
      });
      card.append(retry);return card;
    }));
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
  closeRejectionDetails();
  $("approval-list").replaceChildren();
  $("invitation-list").replaceChildren();
  $("rejection-list").replaceChildren();
  $("approval-count").textContent = "";
});
if (window.AppAuth?.uid) void load();
